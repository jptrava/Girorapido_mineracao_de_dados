package com.girorapido.worker.ingestion;

import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Range;
import org.springframework.data.redis.connection.stream.*;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Consome {@code girorapido:events} (docs/dados.md, seção 2.6).
 *
 * <ul>
 *   <li>Sucesso → {@code XACK} + {@code XDEL} (o stream guarda só o que falta processar).</li>
 *   <li>Mensagem inválida ({@link IllegalArgumentException}) → DLQ, depois ack + del.</li>
 *   <li>Erro transitório (banco fora etc.) → sem ack; fica no PEL e é reprocessada por
 *       {@link #reprocessPending()}. Depois de {@value #MAX_DELIVERIES} entregas → DLQ.</li>
 * </ul>
 */
@Component
public class RedisStreamConsumer {

    private static final Logger logger = LoggerFactory.getLogger(RedisStreamConsumer.class);

    static final long MAX_DELIVERIES = 5;
    static final Duration PENDING_MIN_IDLE = Duration.ofMinutes(5);
    private static final int PENDING_BATCH = 100;

    private final String streamKey;
    private final String dlqKey;
    private final String groupName;
    private final String consumerName;

    private final StringRedisTemplate redisTemplate;
    private final ListingIngestionService ingestionService;

    private StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;

    public RedisStreamConsumer(StringRedisTemplate redisTemplate,
                               ListingIngestionService ingestionService,
                               @Value("${app.redis.stream-name}") String streamKey,
                               @Value("${app.redis.consumer-group}") String groupName,
                               @Value("${app.redis.consumer-name}") String consumerName) {
        this.redisTemplate = redisTemplate;
        this.ingestionService = ingestionService;
        this.streamKey = streamKey;
        this.dlqKey = streamKey + ":dlq";
        this.groupName = groupName;
        this.consumerName = consumerName;
    }

    @PostConstruct
    public void start() {
        // O grupo precisa existir antes do poller: sem ele o XREADGROUP falha com NOGROUP
        // e a subscription é cancelada para sempre.
        createConsumerGroup();

        var options = StreamMessageListenerContainer.StreamMessageListenerContainerOptions.builder()
                .pollTimeout(Duration.ofSeconds(2))
                .batchSize(10)
                .build();

        var connectionFactory = redisTemplate.getConnectionFactory();
        if (connectionFactory == null) {
            throw new IllegalStateException("RedisConnectionFactory não configurada");
        }

        container = StreamMessageListenerContainer.create(connectionFactory, options);
        container.receive(Consumer.from(groupName, consumerName),
                StreamOffset.create(streamKey, ReadOffset.lastConsumed()), this::handle);
        container.start();

        logger.info("Consumer do Redis Stream iniciado. stream={}, grupo={}, consumer={}", streamKey, groupName, consumerName);
    }

    @PreDestroy
    public void stop() {
        if (container != null) {
            container.stop();
        }
    }

    /** Processa uma mensagem; usado pelo listener e pelo reprocessamento do PEL. */
    void handle(MapRecord<String, String, String> message) {
        try {
            ingestionService.process(StreamEnvelope.from(message.getValue()));
            acknowledgeAndDelete(message.getId());
        } catch (IllegalArgumentException e) {
            sendToDlq(message.getId(), message.getValue(), e.getMessage());
        } catch (Exception e) {
            // Transitório: fica no PEL para o reprocessamento.
            logger.error("Erro ao processar mensagem; será reprocessada. id={}", message.getId(), e);
        }
    }

    /**
     * Reprocessa mensagens pendentes há mais de {@link #PENDING_MIN_IDLE} (XPENDING + XCLAIM).
     * Acima de {@value #MAX_DELIVERIES} entregas, a mensagem vai para a DLQ.
     */
    @Scheduled(fixedDelayString = "PT1M", initialDelayString = "PT1M")
    public void reprocessPending() {
        PendingMessages pending = redisTemplate.opsForStream()
                .pending(streamKey, groupName, Range.unbounded(), PENDING_BATCH);

        for (PendingMessage p : pending) {
            if (p.getElapsedTimeSinceLastDelivery().compareTo(PENDING_MIN_IDLE) < 0) {
                continue;
            }

            List<MapRecord<String, Object, Object>> claimed = redisTemplate.opsForStream()
                    .claim(streamKey, groupName, consumerName, PENDING_MIN_IDLE, p.getId());

            if (claimed.isEmpty()) {
                // Conteúdo já não existe no stream (apagado): só limpa o PEL.
                acknowledgeAndDelete(p.getId());
                continue;
            }

            MapRecord<String, String, String> record = toStringRecord(claimed.get(0));
            if (p.getTotalDeliveryCount() >= MAX_DELIVERIES) {
                sendToDlq(record.getId(), record.getValue(),
                        "Excedeu " + MAX_DELIVERIES + " tentativas de processamento");
            } else {
                handle(record);
            }
        }
    }

    private void sendToDlq(RecordId id, Map<String, String> fields, String reason) {
        Map<String, String> dlqFields = new HashMap<>(fields);
        dlqFields.put("error", reason == null ? "erro desconhecido" : reason);
        dlqFields.put("failedAt", Instant.now().toString());
        dlqFields.put("originalId", id.getValue());
        redisTemplate.opsForStream().add(StreamRecords.mapBacked(dlqFields).withStreamKey(dlqKey));
        acknowledgeAndDelete(id);
        logger.warn("Mensagem enviada para a DLQ. id={}, motivo={}", id, reason);
    }

    private void acknowledgeAndDelete(RecordId id) {
        redisTemplate.opsForStream().acknowledge(streamKey, groupName, id);
        redisTemplate.opsForStream().delete(streamKey, id);
    }

    private void createConsumerGroup() {
        try {
            // MKSTREAM: cria o stream se o scraper ainda não publicou nada.
            redisTemplate.execute((RedisCallback<Void>) connection -> {
                connection.streamCommands().xGroupCreate(streamKey.getBytes(), groupName, ReadOffset.from("0-0"), true);
                return null;
            });
            logger.info("Consumer group criado: {}", groupName);
        } catch (Exception e) {
            if (isBusyGroup(e)) {
                logger.info("Consumer group já existe: {}", groupName);
                return;
            }
            throw new IllegalStateException("Não foi possível criar o consumer group do Redis Stream", e);
        }
    }

    private static boolean isBusyGroup(Throwable e) {
        for (Throwable cause = e; cause != null; cause = cause.getCause()) {
            if (cause.getMessage() != null && cause.getMessage().contains("BUSYGROUP")) {
                return true;
            }
        }
        return false;
    }

    @SuppressWarnings("unchecked")
    private static MapRecord<String, String, String> toStringRecord(MapRecord<String, Object, Object> record) {
        Map<String, String> fields = new HashMap<>();
        record.getValue().forEach((k, v) -> fields.put(String.valueOf(k), String.valueOf(v)));
        return StreamRecords.mapBacked(fields).withStreamKey(record.getStream()).withId(record.getId());
    }
}
