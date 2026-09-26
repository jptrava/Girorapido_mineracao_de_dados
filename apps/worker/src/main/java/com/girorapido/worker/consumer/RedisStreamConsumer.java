package com.girorapido.worker.consumer;

import com.girorapido.worker.config.RedisStreamInitializer;
import com.girorapido.worker.job.ListingsIngestionJob;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.connection.stream.Consumer;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.ReadOffset;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
public class RedisStreamConsumer {
    private final Logger logger = LoggerFactory.getLogger(RedisStreamConsumer.class);

    @Value("${app.redis.stream-name}")
    private String STREAM_KEY;

    @Value("${app.redis.consumer-group}")
    private String GROUP_NAME;

    @Value("${app.redis.consumer-name}")
    private String CONSUMER_NAME;

    private final StringRedisTemplate redisTemplate;
    private final ListingsIngestionJob listingsIngestionJob;
    private final RedisStreamInitializer redisStreamInitializer;

    private StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;

    public RedisStreamConsumer(StringRedisTemplate redisTemplate, ListingsIngestionJob listingsIngestionJob,
                                RedisStreamInitializer redisStreamInitializer) {
        this.listingsIngestionJob = listingsIngestionJob;
        this.redisTemplate = redisTemplate;
        this.redisStreamInitializer = redisStreamInitializer;
    }

    @PostConstruct
    public void start() {
        // Garante que o consumer group já existe antes de começar a ler o stream.
        // Sem isso, o poller (assíncrono) pode disparar antes do CommandLineRunner
        // que criava o grupo, causando NOGROUP e cancelando a subscription para sempre.
        redisStreamInitializer.createConsumerGroup();

        StreamMessageListenerContainer.StreamMessageListenerContainerOptions<String, MapRecord<String, String, String>> options =
                StreamMessageListenerContainer.StreamMessageListenerContainerOptions.builder().pollTimeout(Duration.ofSeconds(2)).batchSize(10).build();

        var connectionFactory = redisTemplate.getConnectionFactory();

        if (connectionFactory == null) {
            throw new IllegalStateException("RedisConnectionFactory is not configured");
        }

        container = StreamMessageListenerContainer.create(connectionFactory, options);

        container.receive(Consumer.from(GROUP_NAME, CONSUMER_NAME), StreamOffset.create(STREAM_KEY, ReadOffset.lastConsumed()), this::handleMessage);

        container.start();

        logger.info("Redis Stream consumer started. stream={}, group={}, consumer={}", STREAM_KEY, GROUP_NAME, CONSUMER_NAME);
    }

    private void handleMessage(MapRecord<String, String, String> message) {
        try {
            logger.info("Redis Stream message received. id={}", message.getId());

            listingsIngestionJob.process(message);

            acknowledge(message);
        } catch (IllegalArgumentException e) {
            // Mensagem malformada (campo obrigatório ausente, tipo inválido, etc.)
            // Acknowledge para não acumular no PEL — reprocessar não vai resolver.
            logger.warn("Mensagem descartada (dados inválidos). id={}, motivo={}",
                    message.getId(), e.getMessage());
            acknowledge(message);
        } catch (Exception e) {
            // Erro inesperado (falha de banco, conexão, etc.) — NÃO acknowledge.
            // A mensagem fica no PEL para retry automático.
            logger.error("Erro ao processar mensagem Redis. id={}", message.getId(), e);
        }
    }


    private void acknowledge(MapRecord<String, String, String> message) {
        redisTemplate.opsForStream().acknowledge(GROUP_NAME, message);

        logger.debug("Redis Stream message acknowledged. id={}", message.getId());
    }

    @PreDestroy
    public void stop() {
        if (container != null) {
            container.stop();
        }

        logger.info("Redis Stream consumer stopped. stream={}, group={}, consumer={}", STREAM_KEY, GROUP_NAME, CONSUMER_NAME);
    }
}
