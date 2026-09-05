package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.entity.ModelMarketMetric;
import com.girorapido.worker.entity.ModelMarketMetricId;
import com.girorapido.worker.repository.DealerListingRepository;
import com.girorapido.worker.repository.ModelMarketMetricRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;

/**
 * Testes de integração dos 3 jobs principais do worker contra PostgreSQL real.
 *
 * <p>Estratégia: {@code @DataJpaTest} + {@code @Import} dos jobs (sem Redis, sem scheduler),
 * deixando cada cenário controlável via {@link TestEntityManager} e chamadas diretas
 * aos métodos de negócio — sem depender do trigger do cron.
 *
 * <p>Cenários cobertos:
 * <ol>
 *   <li>Listing novo criado corretamente via {@link ListingsIngestionJob}</li>
 *   <li>Listing existente atualiza {@code lastSeenAt} sem duplicar</li>
 *   <li>Listing vira SOLD após ficar sem scraping via {@link ListingRemovalDetectionJob}</li>
 *   <li>{@code ranking_score} calculado corretamente para 2-3 modelos via {@link GiroEngineJob}</li>
 * </ol>
 */
@DataJpaTest
@ActiveProfiles("jpa-test")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({ ListingsIngestionJob.class, ListingRemovalDetectionJob.class, GiroEngineJob.class })
@TestPropertySource(properties = {
        // valor fixo pequeno para facilitar testes de threshold de remoção
        "app.scraping.removing-interval-hours=24"
})
@DisplayName("Jobs – integração com Postgres")
class JobsIntegrationTest {

    // ------------------------------------------------------------------ //
    //  Infraestrutura                                                      //
    // ------------------------------------------------------------------ //

    @Container
    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
                    .withDatabaseName("girorapido_test")
                    .withUsername("test")
                    .withPassword("test");

    @DynamicPropertySource
    static void postgresProps(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",      POSTGRES::getJdbcUrl);
        r.add("spring.datasource.username", POSTGRES::getUsername);
        r.add("spring.datasource.password", POSTGRES::getPassword);
        r.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        r.add("spring.flyway.enabled", () -> "true");
    }

    @Autowired DealerListingRepository     listingRepo;
    @Autowired ModelMarketMetricRepository metricRepo;
    @Autowired TestEntityManager           em;

    @Autowired ListingsIngestionJob        ingestionJob;
    @Autowired ListingRemovalDetectionJob  removalJob;
    @Autowired GiroEngineJob               giroEngine;

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    /** Instante base fixo para deixar os cenários determinísticos. */
    private static final Instant NOW = Instant.parse("2026-06-15T10:00:00Z");

    /**
     * Constrói um {@link MapRecord} fake a partir de um mapa de campos,
     * sem depender de Redis — apenas o tipo que {@link ListingsIngestionJob#process} aceita.
     */
    private org.springframework.data.redis.connection.stream.MapRecord<String, String, String>
    record(String externalId, String portal, String model,
           String price, String location, Instant seenAt) {

        return org.springframework.data.redis.connection.stream.MapRecord
                .create("stream", java.util.Map.of(
                        "externalId", externalId,
                        "portal",     portal,
                        "model",      model,
                        "price",      price,
                        "location",   location,
                        "seenAt",     seenAt.toString()
                ))
                .withId(org.springframework.data.redis.connection.stream.RecordId.of("0-0"));
    }

    /** Persiste e faz flush imediato, garantindo que o banco veja os dados. */
    private DealerListing persist(DealerListing listing) {
        return em.persistFlushFind(listing);
    }

    @BeforeEach
    void cleanDatabase() {
        // Limpa na ordem correta por causa de constraints
        metricRepo.deleteAll();
        listingRepo.deleteAll();
        em.flush();
    }

    // ================================================================== //
    //  Cenário 1 – Listing NOVO criado corretamente                       //
    // ================================================================== //

    @Nested
    @DisplayName("Cenário 1: listing novo é criado corretamente")
    class NewListingCreation {

        @Test
        @DisplayName("listing não existente deve ser inserido com campos corretos")
        void newListing_isPersistedWithAllFields() {
            ingestionJob.process(record(
                    "ext-001", "olx", "VW Gol 1.0",
                    "35000.00", "São Paulo - SP", NOW));

            em.flush();
            em.clear();

            Optional<DealerListing> found = listingRepo.findByPortalAndExternalId("olx", "ext-001");

            assertThat(found).isPresent();

            DealerListing listing = found.get();
            assertThat(listing.getId()).isNotNull();
            assertThat(listing.getNormalizedModel()).isEqualTo("VW Gol 1.0");
            assertThat(listing.getPrice()).isEqualByComparingTo("35000.00");
            assertThat(listing.getLocation()).isEqualTo("São Paulo - SP");
            assertThat(listing.getStatus()).isEqualTo(ListingStatus.ACTIVE);
            assertThat(listing.isGhost()).isFalse();
            assertThat(listing.getSoldAt()).isNull();
            assertThat(listing.getFirstSeenAt()).isEqualTo(NOW);
            assertThat(listing.getLastSeenAt()).isEqualTo(NOW);
        }

        @Test
        @DisplayName("dois portais diferentes com mesmo externalId geram duas entradas independentes")
        void newListing_sameExternalIdDifferentPortals_createdSeparately() {
            ingestionJob.process(record("ext-001", "olx",       "Gol", "35000", "SP", NOW));
            ingestionJob.process(record("ext-001", "webmotors", "Gol", "36000", "SP", NOW));

            em.flush();
            em.clear();

            assertThat(listingRepo.findAll()).hasSize(2);
        }
    }

    // ================================================================== //
    //  Cenário 2 – Listing EXISTENTE atualiza sem duplicar                //
    // ================================================================== //

    @Nested
    @DisplayName("Cenário 2: listing existente atualiza lastSeenAt sem duplicar")
    class ExistingListingUpdate {

        @Test
        @DisplayName("segunda ingestão do mesmo listing atualiza lastSeenAt sem criar nova linha")
        void existingListing_updatesLastSeenAt_noDuplicate() {
            // arrange: primeira ingestão
            ingestionJob.process(record(
                    "ext-100", "olx", "VW Gol 1.0",
                    "35000.00", "SP", NOW));
            em.flush();
            em.clear();

            Instant afterFirstIngest = listingRepo
                    .findByPortalAndExternalId("olx", "ext-100")
                    .orElseThrow()
                    .getLastSeenAt();

            // pequena pausa para garantir que Instant.now() avance
            try { Thread.sleep(10); } catch (InterruptedException ignored) {}

            // act: segunda ingestão do mesmo listing
            ingestionJob.process(record(
                    "ext-100", "olx", "VW Gol 1.0",
                    "35000.00", "SP", NOW.plus(6, ChronoUnit.HOURS)));
            em.flush();
            em.clear();

            // assert: ainda é uma única linha e lastSeenAt avançou
            List<DealerListing> all = listingRepo.findAll();
            assertThat(all).hasSize(1);

            DealerListing listing = all.get(0);
            // lastSeenAt deve ser mais recente do que após a primeira ingestão
            assertThat(listing.getLastSeenAt()).isAfter(afterFirstIngest);
            // firstSeenAt é imutável — deve ser anterior ou igual ao lastSeenAt
            assertThat(listing.getFirstSeenAt()).isBeforeOrEqualTo(listing.getLastSeenAt());
        }

        @Test
        @DisplayName("atualização de preço reflete na linha sem criar duplicata")
        void existingListing_priceUpdate_reflectsCorrectly() {
            ingestionJob.process(record("ext-200", "olx", "Civic", "90000.00", "RJ", NOW));
            em.flush();
            em.clear();

            ingestionJob.process(record("ext-200", "olx", "Civic", "95000.00", "RJ",
                    NOW.plus(1, ChronoUnit.DAYS)));
            em.flush();
            em.clear();

            DealerListing listing = listingRepo.findByPortalAndExternalId("olx", "ext-200").orElseThrow();
            assertThat(listing.getPrice()).isEqualByComparingTo("95000.00");
            assertThat(listingRepo.count()).isEqualTo(1);
        }
    }

    // ================================================================== //
    //  Cenário 3 – Listing vira SOLD após sumir dos scrapers              //
    // ================================================================== //

    @Nested
    @DisplayName("Cenário 3: listing vira SOLD após ficar sem checagem")
    class ListingRemovalDetection {

        @Test
        @DisplayName("listing ativo sem aparição por 3+ intervalos é marcado como SOLD")
        void staleActiveListing_isMarkedSold() {
            // arrange: listing cujo lastSeenAt é mais antigo que 3 × 24h = 72h
            // Usa Instant.now() como referência para que o threshold do job (now - 72h) coincida
            Instant oldSeen = Instant.now().minus(73, ChronoUnit.HOURS);
            DealerListing stale = DealerListing.create(
                    "ext-stale", "olx", "Fiat Uno", new BigDecimal("20000"), "MG", oldSeen);
            persist(stale);

            // act: o job usa Instant.now() internamente — threshold = now - 72h
            // oldSeen (73h atrás) < threshold → listagem marcada como SOLD
            // basta garantir que o threshold (72h atrás de now) seja anterior a oldSeen (73h)
            removalJob.detectRemovedListings();
            em.flush();
            em.clear();

            // assert
            DealerListing found = listingRepo.findByPortalAndExternalId("olx", "ext-stale").orElseThrow();
            assertThat(found.getStatus()).isEqualTo(ListingStatus.SOLD);
            assertThat(found.getSoldAt()).isNotNull();
        }

        @Test
        @DisplayName("listing ativo recente NÃO é marcado como SOLD")
        void recentActiveListing_remainsActive() {
            // O job usa Instant.now() como referência; threshold = now - 3×24h = now - 72h.
            // lastSeenAt = now - 1h está dentro do intervalo seguro.
            DealerListing recent = DealerListing.create(
                    "ext-fresh", "olx", "Honda Fit", new BigDecimal("50000"), "SP",
                    Instant.now().minus(1, ChronoUnit.HOURS));
            persist(recent);

            removalJob.detectRemovedListings();
            em.flush();
            em.clear();

            DealerListing found = listingRepo.findByPortalAndExternalId("olx", "ext-fresh").orElseThrow();
            assertThat(found.getStatus()).isEqualTo(ListingStatus.ACTIVE);
            assertThat(found.getSoldAt()).isNull();
        }

        @Test
        @DisplayName("listing já SOLD não é processado novamente pelo job de remoção")
        void alreadySoldListing_isNotReprocessed() {
            // arrange: listing já vendido com soldAt recente
            Instant soldTs = NOW.minus(1, ChronoUnit.HOURS);
            DealerListing sold = DealerListing.create(
                    "ext-sold", "olx", "Toyota Corolla", new BigDecimal("80000"), "SP",
                    NOW.minus(80, ChronoUnit.HOURS)); // lastSeenAt velho
            sold.markSold(soldTs);
            persist(sold);

            removalJob.detectRemovedListings();
            em.flush();
            em.clear();

            DealerListing found = listingRepo.findByPortalAndExternalId("olx", "ext-sold").orElseThrow();
            // soldAt não deve ser sobrescrito
            assertThat(found.getSoldAt()).isEqualTo(soldTs);
        }
    }

    // ================================================================== //
    //  Cenário 4 – ranking_score calculado corretamente                   //
    // ================================================================== //

    @Nested
    @DisplayName("Cenário 4: ranking_score recalculado corretamente")
    class RankingScoreCalculation {

        /**
         * Fórmula do GiroEngineJob:
         *   score = soldLast7Days × 0.6 + soldLast30Days × 0.4
         *
         * <p>Para "VW Gol" em "SP": 3 vendidos nos 7 dias + 5 vendidos nos 30 dias
         *   score = 3 × 0.6 + 5 × 0.4 = 1.8 + 2.0 = 3.8000
         */
        @Test
        @DisplayName("score de um modelo com 3 vendas em 7d e 5 em 30d deve ser 3.8000")
        void rankingScore_isCalculatedWithWeightedFormula() {
            Instant ref = Instant.now();

            // 3 listings vendidos nos últimos 7 dias
            for (int i = 1; i <= 3; i++) {
                DealerListing l = DealerListing.create(
                        "gol-7d-" + i, "olx", "VW Gol", new BigDecimal("35000"), "SP",
                        ref.minus(10, ChronoUnit.DAYS));
                l.markSold(ref.minus(i, ChronoUnit.DAYS)); // soldAt dentro de 7d
                persist(l);
            }

            // 2 listings vendidos entre 7d e 30d (contribuem apenas para soldLast30Days)
            for (int i = 1; i <= 2; i++) {
                DealerListing l = DealerListing.create(
                        "gol-30d-" + i, "olx", "VW Gol", new BigDecimal("35000"), "SP",
                        ref.minus(35, ChronoUnit.DAYS));
                l.markSold(ref.minus(8 + i, ChronoUnit.DAYS)); // soldAt entre 8d e 30d
                persist(l);
            }

            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            ModelMarketMetric metric = metricRepo
                    .findById(new ModelMarketMetricId("VW Gol", "SP"))
                    .orElseThrow(() -> new AssertionError("Métrica não encontrada para VW Gol / SP"));

            // sold7d=3, sold30d=5 (3 em 7d + 2 só em 30d)  →  3×0.6 + 5×0.4 = 3.8000
            assertThat(metric.getSoldLast7Days()).isEqualTo(3);
            assertThat(metric.getSoldLast30Days()).isEqualTo(5);
            assertThat(metric.getRankingScore())
                    .isNotNull()
                    .isEqualByComparingTo("3.8000");
        }

        @Test
        @DisplayName("modelos diferentes em mesma localização geram métricas separadas")
        void differentModels_sameLocation_generateIndependentMetrics() {
            Instant ref = Instant.now();

            // Modelo A: 2 vendas 7d
            for (int i = 1; i <= 2; i++) {
                DealerListing l = DealerListing.create(
                        "civic-" + i, "olx", "Honda Civic", new BigDecimal("90000"), "RJ",
                        ref.minus(10, ChronoUnit.DAYS));
                l.markSold(ref.minus(i, ChronoUnit.DAYS));
                persist(l);
            }

            // Modelo B: 1 venda 7d
            DealerListing l = DealerListing.create(
                    "corolla-1", "olx", "Toyota Corolla", new BigDecimal("100000"), "RJ",
                    ref.minus(10, ChronoUnit.DAYS));
            l.markSold(ref.minus(2, ChronoUnit.DAYS));
            persist(l);

            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            ModelMarketMetric civic = metricRepo
                    .findById(new ModelMarketMetricId("Honda Civic", "RJ"))
                    .orElseThrow();
            ModelMarketMetric corolla = metricRepo
                    .findById(new ModelMarketMetricId("Toyota Corolla", "RJ"))
                    .orElseThrow();

            // Civic: 2×0.6 + 2×0.4 = 2.0000
            assertThat(civic.getSoldLast7Days()).isEqualTo(2);
            assertThat(civic.getRankingScore()).isEqualByComparingTo("2.0000");

            // Corolla: 1×0.6 + 1×0.4 = 1.0000
            assertThat(corolla.getSoldLast7Days()).isEqualTo(1);
            assertThat(corolla.getRankingScore()).isEqualByComparingTo("1.0000");
        }

        @Test
        @DisplayName("modelo sem nenhuma venda tem ranking_score 0.0000")
        void modelWithNoSales_hasZeroRankingScore() {
            Instant ref = Instant.now();

            // 2 listings ativos, sem vendas
            for (int i = 1; i <= 2; i++) {
                persist(DealerListing.create(
                        "ativo-" + i, "olx", "Chevrolet Onix",
                        new BigDecimal("60000"), "MG", ref.minus(i, ChronoUnit.DAYS)));
            }
            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            ModelMarketMetric metric = metricRepo
                    .findById(new ModelMarketMetricId("Chevrolet Onix", "MG"))
                    .orElseThrow();

            assertThat(metric.getActiveListingsCount()).isEqualTo(2);
            assertThat(metric.getSoldLast7Days()).isZero();
            assertThat(metric.getSoldLast30Days()).isZero();
            // 0×0.6 + 0×0.4 = 0.0000
            assertThat(metric.getRankingScore()).isEqualByComparingTo("0.0000");
            assertThat(metric.getAverageDaysOnLot()).isNull();
        }

        @Test
        @DisplayName("upsert sobrescreve a métrica anterior quando o job roda novamente")
        void upsert_overwritesPreviousMetric_onSecondRun() {
            Instant ref = Instant.now();

            DealerListing l = DealerListing.create(
                    "uno-1", "olx", "Fiat Uno", new BigDecimal("20000"), "BA",
                    ref.minus(5, ChronoUnit.DAYS));
            l.markSold(ref.minus(1, ChronoUnit.DAYS));
            persist(l);
            em.flush();
            em.clear();

            // Primeira rodada
            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            ModelMarketMetric first = metricRepo.findById(new ModelMarketMetricId("Fiat Uno", "BA")).orElseThrow();
            assertThat(first.getSoldLast7Days()).isEqualTo(1);

            // O único listing agora passa de SOLD para um estado em que não afeta —
            // simulamos via deleção e reinserção apenas como ATIVO (zero vendas)
            listingRepo.deleteAll();
            persist(DealerListing.create("uno-new", "olx", "Fiat Uno", new BigDecimal("22000"), "BA", ref));
            em.flush();
            em.clear();

            // Segunda rodada
            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            ModelMarketMetric second = metricRepo.findById(new ModelMarketMetricId("Fiat Uno", "BA")).orElseThrow();
            assertThat(second.getSoldLast7Days()).isZero();
            assertThat(second.getActiveListingsCount()).isEqualTo(1);
        }
    }
}
