package com.girorapido.worker.consumer;

import com.redis.testcontainers.RedisContainer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.RecordId;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatNoException;
import static org.awaitility.Awaitility.await;

/**
 * Testes de integração do {@link RedisStreamConsumer} usando um Redis real
 * provisionado pelo Testcontainers.
 *
 * <p>O consumer é iniciado via {@code @PostConstruct} no contexto Spring,
 * portanto basta publicar mensagens no stream e verificar o comportamento
 * esperado (ACK das mensagens).
 */
@SpringBootTest
@ActiveProfiles("test")
@Testcontainers
@DisplayName("RedisStreamConsumer – integração")
class RedisStreamConsumerIntegrationTest {

    static final String STREAM_KEY   = "test-stream";
    static final String GROUP_NAME   = "test-group";
    static final String CONSUMER_NAME = "test-consumer";

    @Container
    static final RedisContainer REDIS =
            new RedisContainer(DockerImageName.parse("redis:7-alpine"));

    @DynamicPropertySource
    static void redisProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.data.redis.url", REDIS::getRedisURI);
        registry.add("app.redis.stream-name",  () -> STREAM_KEY);
        registry.add("app.redis.consumer-group", () -> GROUP_NAME);
        registry.add("app.redis.consumer-name",  () -> CONSUMER_NAME);
    }

    @Autowired
    private StringRedisTemplate redisTemplate;

    @Autowired
    private RedisStreamConsumer consumer;

    // ------------------------------------------------------------------ //
    //  Setup / teardown                                                    //
    // ------------------------------------------------------------------ //

    @BeforeEach
    void createGroupIfNeeded() {
        // O RedisStreamInitializer já cria o grupo ao subir o contexto;
        // este bloco é apenas uma garantia caso o contexto seja compartilhado.
        try {
            redisTemplate.opsForStream().createGroup(STREAM_KEY, GROUP_NAME);
        } catch (Exception ignored) {
            // BUSYGROUP – grupo já existe, sem problema
        }
    }

    @AfterEach
    void cleanStream() {
        redisTemplate.delete(STREAM_KEY);
    }

    // ------------------------------------------------------------------ //
    //  Testes                                                              //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("consumer deve ser criado e inicializado sem erros")
    void consumer_shouldBeInitializedSuccessfully() {
        assertThat(consumer).isNotNull();
    }

    @Test
    @DisplayName("mensagem publicada no stream deve ser consumida e reconhecida (ACK)")
    void publishedMessage_shouldBeAcknowledged() {
        // act – publica uma mensagem no stream
        RecordId recordId = redisTemplate.opsForStream()
                .add(MapRecord.create(STREAM_KEY, Map.of("plate", "ABC-1234", "source", "apify")));

        assertThat(recordId).isNotNull();

        // assert – aguarda o consumer processar e fazer ACK (máx 10 s)
        await()
                .atMost(10, TimeUnit.SECONDS)
                .pollInterval(500, TimeUnit.MILLISECONDS)
                .untilAsserted(() -> {
                    // Mensagens pendentes (PEL) devem ser zero após o ACK
                    var pending = redisTemplate.opsForStream()
                            .pending(STREAM_KEY, GROUP_NAME, org.springframework.data.domain.Range.unbounded(), 100L);
                    assertThat(pending).isEmpty();
                });
    }

    @Test
    @DisplayName("múltiplas mensagens publicadas devem ser todas reconhecidas")
    void multipleMessages_shouldAllBeAcknowledged() {
        // act – publica 5 mensagens
        for (int i = 1; i <= 5; i++) {
            redisTemplate.opsForStream()
                    .add(MapRecord.create(STREAM_KEY,
                            Map.of("index", String.valueOf(i), "source", "test")));
        }

        // assert – aguarda todas serem ACKadas
        await()
                .atMost(15, TimeUnit.SECONDS)
                .pollInterval(500, TimeUnit.MILLISECONDS)
                .untilAsserted(() -> {
                    var pending = redisTemplate.opsForStream()
                            .pending(STREAM_KEY, GROUP_NAME, org.springframework.data.domain.Range.unbounded(), 100L);
                    assertThat(pending).isEmpty();
                });
    }

    @Test
    @DisplayName("stop() deve ser chamado sem lançar exceção")
    void stop_shouldNotThrow() {
        assertThatNoException().isThrownBy(() -> consumer.stop());
    }
}
