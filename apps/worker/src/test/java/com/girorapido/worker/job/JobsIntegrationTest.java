package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.entity.ModelMarketMetric;
import com.girorapido.worker.entity.ModelMarketMetricId;
import com.girorapido.worker.processing.normalization.VehicleNormalizer;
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
import org.springframework.boot.test.mock.mockito.MockBean;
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
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;

/**
 * Testes de integração dos 3 jobs principais do worker contra PostgreSQL real.
 *
 * <p>Estratégia: {@code @DataJpaTest} + {@code @Import} dos jobs (sem Redis, sem scheduler),
 * deixando cada cenário controlável via {@link TestEntityManager} e chamadas diretas
 * aos métodos de negócio — sem depender do trigger do cron.
 *
 * <p>{@link VehicleNormalizer} é mockado como passthrough — testes de normalização
 * estão em {@code VehicleNormalizerTest}. Aqui testamos persistência e lógica de jobs.
 *
 * <h2>Fórmula de ranking (por janela)</h2>
 * <pre>
 *   score = vendas na janela / (média de dias de pátio na janela + 5)
 * </pre>
 *
 * <p>Cenários cobertos:
 * <ol>
 *   <li>Listing novo criado corretamente via {@link ListingsIngestionJob}</li>
 *   <li>Listing existente atualiza {@code lastSeenAt} sem duplicar</li>
 *   <li>Listing vira SOLD após ficar sem scraping via {@link ListingRemovalDetectionJob}</li>
 *   <li>{@code ranking_score_7d/_30d} calculados por janela via {@link GiroEngineJob}</li>
 * </ol>
 */
@DataJpaTest
@ActiveProfiles("jpa-test")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({ ListingsIngestionJob.class, ListingRemovalDetectionJob.class, GiroEngineJob.class })
@TestPropertySource(properties = {
        // valor fixo pequeno para facilitar testes de threshold de remoção
        "app.scraping.removing-interval-hours=24",
        "app.scraping.auto-mark-sold-enabled=true"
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
        // O worker não é dono do schema — as migrations vivem no apps/backend (fonte única
        // de verdade). Aponta o Flyway de teste para lá via caminho relativo (CWD = apps/worker).
        r.add("spring.flyway.locations", () -> "filesystem:../backend/src/main/resources/db/migration");
    }

    @Autowired DealerListingRepository     listingRepo;
    @Autowired ModelMarketMetricRepository metricRepo;
    @Autowired TestEntityManager           em;

    @Autowired ListingsIngestionJob        ingestionJob;
    @Autowired ListingRemovalDetectionJob  removalJob;
    @Autowired GiroEngineJob               giroEngine;

    /** Normalizer como passthrough — testes de normalização estão em VehicleNormalizerTest. */
    @MockBean
    private VehicleNormalizer vehicleNormalizer;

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
    void setUp() {
        // Limpa na ordem correta por causa de constraints
        metricRepo.deleteAll();
        listingRepo.deleteAll();
        em.flush();

        // Normalizer passthrough — retorna exatamente o que recebe
        lenient().when(vehicleNormalizer.normalize(anyString()))
                .thenAnswer(invocation -> invocation.getArgument(0));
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
    @DisplayName("Cenário 4: métricas por janela de 7d e 30d")
    class RankingScoreCalculation {

        /**
         * Para "VW Gol" em "SP": 3 vendidos nos 7d + 2 vendidos entre 8d e 30d.
         * <pre>
         *   7d:  daysOnLot = [9, 8, 7]         → avg  8.00 → score 3 / (8 + 5)  = 0.2308
         *   30d: daysOnLot = [9, 8, 7, 26, 25] → avg 15.00 → score 5 / (15 + 5) = 0.2500
         * </pre>
         */
        @Test
        @DisplayName("média e score calculados separadamente por janela")
        void rankingScore_isCalculatedWithCorrectedFormula() {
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

            assertThat(metric.getSoldLast7Days()).isEqualTo(3);
            assertThat(metric.getSoldLast30Days()).isEqualTo(5);
            assertThat(metric.getAverageDaysOnLot7d()).isEqualByComparingTo("8.00");
            assertThat(metric.getAverageDaysOnLot30d()).isEqualByComparingTo("15.00");
            assertThat(metric.getRankingScore7d()).isEqualByComparingTo("0.2308");
            assertThat(metric.getRankingScore30d()).isEqualByComparingTo("0.2500");
            assertThat(metric.getAvgPrice()).isEqualByComparingTo("35000.00");
        }

        @Test
        @DisplayName("modelos diferentes em mesma localização geram métricas separadas")
        void differentModels_sameLocation_generateIndependentMetrics() {
            Instant ref = Instant.now();

            // Modelo A — Honda Civic: 2 vendas 7d, preço 90000
            for (int i = 1; i <= 2; i++) {
                DealerListing l = DealerListing.create(
                        "civic-" + i, "olx", "Honda Civic", new BigDecimal("90000"), "RJ",
                        ref.minus(10, ChronoUnit.DAYS));
                l.markSold(ref.minus(i, ChronoUnit.DAYS));
                persist(l);
            }

            // Modelo B — Toyota Corolla: 1 venda 7d, preço 100000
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

            // Civic: daysOnLot=[9,8] avg=8.5 → 2 / (8.5+5) ≈ 0.1481
            assertThat(civic.getSoldLast7Days()).isEqualTo(2);
            assertThat(civic.getRankingScore7d()).isEqualByComparingTo("0.1481");

            // Corolla: daysOnLot=[8] avg=8.0 → 1 / (8.0+5) ≈ 0.0769
            assertThat(corolla.getSoldLast7Days()).isEqualTo(1);
            assertThat(corolla.getRankingScore7d()).isEqualByComparingTo("0.0769");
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
            assertThat(metric.getRankingScore7d()).isEqualByComparingTo("0.0000");
            assertThat(metric.getRankingScore30d()).isEqualByComparingTo("0.0000");
            assertThat(metric.getAverageDaysOnLot7d()).isNull();
            assertThat(metric.getAverageDaysOnLot30d()).isNull();
            assertThat(metric.getAvgPrice()).isEqualByComparingTo("60000.00");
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
    
        @Test
        @DisplayName("métrica sem anúncio ativo nem venda em 30d é removida; venda antiga não conta")
        void staleMetric_isRemoved() {
            Instant ref = Instant.now();

            DealerListing recent = DealerListing.create(
                    "ka-1", "olx", "Ford Ka", new BigDecimal("30000"), "PR", ref.minus(12, ChronoUnit.DAYS));
            recent.markSold(ref.minus(2, ChronoUnit.DAYS));
            persist(recent);
            DealerListing old = DealerListing.create(
                    "ka-old", "olx", "Ford Ka", new BigDecimal("30000"), "PR", ref.minus(400, ChronoUnit.DAYS));
            old.markSold(ref.minus(40, ChronoUnit.DAYS));
            persist(old);
            // Outro modelo ativo mantém a base não vazia (base vazia não remove nada — ver teste abaixo)
            persist(DealerListing.create(
                    "uno-ativo", "olx", "Fiat Uno", new BigDecimal("25000"), "PR", ref.minus(1, ChronoUnit.DAYS)));
            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            ModelMarketMetric ka = metricRepo.findById(new ModelMarketMetricId("Ford Ka", "PR")).orElseThrow();
            assertThat(ka.getSoldLast30Days()).isEqualTo(1);
            assertThat(ka.getAverageDaysOnLot30d()).isEqualByComparingTo("10.00");

            // A venda recente sai da base: nada ativo nem vendido em 30d → métrica removida
            listingRepo.delete(listingRepo.findByPortalAndExternalId("olx", "ka-1").orElseThrow());
            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            assertThat(metricRepo.findById(new ModelMarketMetricId("Ford Ka", "PR"))).isEmpty();
        }
    
        @Test
        @DisplayName("base vazia (ingestão parada) preserva as métricas anteriores")
        void emptyBase_keepsPreviousMetrics() {
            Instant ref = Instant.now();
            DealerListing l = DealerListing.create(
                    "hb20-1", "olx", "Hyundai HB20", new BigDecimal("70000"), "SC", ref.minus(6, ChronoUnit.DAYS));
            l.markSold(ref.minus(1, ChronoUnit.DAYS));
            persist(l);
            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();
            assertThat(metricRepo.findById(new ModelMarketMetricId("Hyundai HB20", "SC"))).isPresent();

            listingRepo.deleteAll();
            em.flush();
            em.clear();

            giroEngine.calculateMarketMetrics();
            em.flush();
            em.clear();

            assertThat(metricRepo.findById(new ModelMarketMetricId("Hyundai HB20", "SC"))).isPresent();
        }
    }
}
