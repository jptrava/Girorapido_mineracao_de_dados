package com.girorapido.worker.ingestion;

import com.girorapido.worker.PostgresTestSupport;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.repository.DealerListingRepository;
import com.redis.testcontainers.RedisContainer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.StreamRecords;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

/** Fluxo completo: envelope no Redis Stream → Postgres, ack + XDEL, DLQ (docs/dados.md, seção 2.6). */
@SpringBootTest
@Testcontainers
@DisplayName("RedisStreamConsumer — integração")
class RedisStreamConsumerIntegrationTest extends PostgresTestSupport {

    static final String STREAM = "test-events";
    static final String DLQ = STREAM + ":dlq";

    @Container
    static final RedisContainer REDIS = new RedisContainer(DockerImageName.parse("redis:7-alpine"));

    @DynamicPropertySource
    static void redisProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.data.redis.url", REDIS::getRedisURI);
        registry.add("app.redis.stream-name", () -> STREAM);
        registry.add("app.redis.consumer-group", () -> "test-group");
        registry.add("app.redis.consumer-name", () -> "test-consumer");
    }

    @Autowired private StringRedisTemplate redis;
    @Autowired private DealerListingRepository listingRepository;

    @AfterEach
    void cleanUp() {
        redis.delete(DLQ);
        listingRepository.deleteAll();
    }

    @Test
    @DisplayName("listing.observed válido: grava o anúncio e remove a mensagem do stream")
    void validMessage_isPersistedAndDeleted() {
        publish(Map.of(
                "schemaVersion", "1", "provider", "webmotors", "type", "listing.observed",
                "externalId", "WM-OK", "observedAt", "2026-10-06T13:00:00Z",
                "payload", """
                        {"brand": "FIAT", "model": "STRADA", "version": "1.3 FIREFLY FLEX VOLCANO CD MANUAL",
                         "yearModel": 2023, "price": 95000, "location": "SP", "city": "Campinas"}
                        """));

        await().atMost(Duration.ofSeconds(15)).untilAsserted(() ->
                assertThat(listingRepository.findByPortalAndExternalId("webmotors", "WM-OK"))
                        .hasValueSatisfying(l -> {
                            assertThat(l.getStatus()).isEqualTo(ListingStatus.ACTIVE);
                            assertThat(l.getNormalizedModel()).isEqualTo("FIAT STRADA");
                        }));
        await().atMost(Duration.ofSeconds(5)).untilAsserted(() -> {
            assertThat(redis.opsForStream().size(STREAM)).isZero();
            assertThat(redis.opsForStream().pending(STREAM, "test-group").getTotalPendingMessages()).isZero();
        });
    }

    @Test
    @DisplayName("provedor sem adapter: vai para a DLQ com o motivo, e sai do stream")
    void unknownProvider_goesToDlq() {
        publish(Map.of(
                "schemaVersion", "1", "provider", "icarros", "type", "listing.observed",
                "externalId", "ICARROS-1", "observedAt", "2026-10-06T13:00:00Z", "payload", "{}"));

        await().atMost(Duration.ofSeconds(15)).untilAsserted(() ->
                assertThat(redis.opsForStream().size(DLQ)).isEqualTo(1));

        List<MapRecord<String, Object, Object>> dlq = redis.opsForStream().range(DLQ, org.springframework.data.domain.Range.unbounded());
        assertThat(dlq.get(0).getValue())
                .containsEntry("externalId", "ICARROS-1")
                .containsEntry("error", "Provedor sem adapter: icarros")
                .containsKeys("failedAt", "originalId");
        assertThat(redis.opsForStream().size(STREAM)).isZero();
    }

    @Test
    @DisplayName("envelope sem campo obrigatório: vai para a DLQ")
    void malformedEnvelope_goesToDlq() {
        publish(Map.of("provider", "webmotors", "type", "listing.alive", "externalId", "WM-X"));

        await().atMost(Duration.ofSeconds(15)).untilAsserted(() ->
                assertThat(redis.opsForStream().size(DLQ)).isEqualTo(1));
    }

    private void publish(Map<String, String> fields) {
        redis.opsForStream().add(StreamRecords.mapBacked(fields).withStreamKey(STREAM));
    }
}
