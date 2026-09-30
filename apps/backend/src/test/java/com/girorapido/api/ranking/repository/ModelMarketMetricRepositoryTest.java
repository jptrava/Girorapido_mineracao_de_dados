package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingItemResponse;
import com.girorapido.api.ranking.service.RankingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Valida a JPQL de {@link ModelMarketMetricRepository#findByFilters} contra Postgres real
 * (schema via Flyway), cobrindo combinações de filtros simultâneos e as janelas de 7d/30d
 * (estas via {@link RankingService}, para validar também a ordenação gerada).
 */
@DataJpaTest
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("ModelMarketMetricRepository – integração (Postgres)")
class ModelMarketMetricRepositoryTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired ModelMarketMetricRepository repository;
    @Autowired ListingRepository listingRepository;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach
    void seed() {
        metric("HONDA CIVIC", "SP", "10", 12, "120000");
        metric("HONDA CITY", "SP", "20", 8, "95000");
        metric("TOYOTA COROLLA", "SP", "15", 20, "130000");
        metric("CAOA CHERY TIGGO 5X", "SP", "25", 5, "110000");
        metric("HONDA CIVIC", "RJ", "12", 6, "118000");

        week("HONDA CIVIC", "4", 3, "0.3333");
        week("TOYOTA COROLLA", "12", 5, "0.2941");
        week("HONDA CITY", null, 0, "0");
        week("CAOA CHERY TIGGO 5X", null, 0, "0");

        listing("HONDA CIVIC", "SP", "Campinas", 2019);
        listing("HONDA CIVIC", "SP", "São Paulo", 2023);
        listing("HONDA CITY", "SP", "Campinas", 2022);
        listing("TOYOTA COROLLA", "SP", "Campinas", 2021);
        listing("CAOA CHERY TIGGO 5X", "SP", "São Paulo", 2020);
    }

    @Test
    @DisplayName("marca filtra por prefixo do modelo, inclusive marcas com espaço")
    void brand() {
        assertThat(models(null, null, null, "HONDA", null, null)).containsExactly("HONDA CITY", "HONDA CIVIC");
        assertThat(models(null, null, null, "CAOA CHERY", null, null)).containsExactly("CAOA CHERY TIGGO 5X");
    }

    @Test
    @DisplayName("curingas do LIKE em marca e busca são literais, não 'casa tudo'")
    void likeWildcardsAreEscaped() {
        assertThat(new RankingService(repository, listingRepository)
                .getRanking("SP", PeriodType.LAST_30_DAYS, null, "%", null, null, null, null, null, "_",
                        null, null, null, null, 0, 20).content()).isEmpty();
        assertThat(ranking(PeriodType.LAST_30_DAYS, null, null, null, null)).hasSize(4);
    }

    @Test
    @DisplayName("marca + preço livre + cidade combinados")
    void brandPriceCity() {
        assertThat(models("Campinas", new BigDecimal("100000"), null, "HONDA", null, null))
                .containsExactly("HONDA CIVIC");
        assertThat(models("Campinas", null, new BigDecimal("100000"), "HONDA", null, null))
                .containsExactly("HONDA CITY");
    }

    @Test
    @DisplayName("cidade e ano precisam casar no mesmo anúncio")
    void cityAndYearSameListing() {
        // Civic tem anúncio 2019 em Campinas e 2023 em São Paulo: não há Civic ≥ 2022 em Campinas.
        assertThat(models("Campinas", null, null, null, 2022, null)).containsExactly("HONDA CITY");
        assertThat(models("São Paulo", null, null, null, 2022, null)).containsExactly("HONDA CIVIC");
    }

    @Test
    @DisplayName("faixa de ano sem cidade")
    void yearRange() {
        assertThat(models(null, null, null, null, 2020, 2021))
                .containsExactly("CAOA CHERY TIGGO 5X", "TOYOTA COROLLA");
    }

    @Test
    @DisplayName("marcas disponíveis vêm do catálogo e só da UF pedida")
    void brandsByLocation() {
        assertThat(repository.findBrandsByLocation("SP")).containsExactly("CAOA CHERY", "HONDA", "TOYOTA");
        assertThat(repository.findBrandsByLocation("RJ")).containsExactly("HONDA");
    }

    @Test
    @DisplayName("7 dias: ordena pelo score da janela e modelos sem venda ficam no final")
    void weeklyDefaultSort() {
        assertThat(ranking(PeriodType.LAST_7_DAYS, null, null, null, null))
                .containsExactly("HONDA CIVIC", "TOYOTA COROLLA", "CAOA CHERY TIGGO 5X", "HONDA CITY");
    }

    @Test
    @DisplayName("30 dias: ordena pelo score da janela de 30d")
    void monthlyDefaultSort() {
        assertThat(ranking(PeriodType.LAST_30_DAYS, null, null, null, null))
                .containsExactly("TOYOTA COROLLA", "HONDA CIVIC", "HONDA CITY", "CAOA CHERY TIGGO 5X");
    }

    @Test
    @DisplayName("ordenar por dias mantém modelos sem venda no final, em ASC e DESC")
    void sortByDaysNullsLast() {
        assertThat(ranking(PeriodType.LAST_7_DAYS, null, null, "days", "ASC"))
                .containsExactly("HONDA CIVIC", "TOYOTA COROLLA", "CAOA CHERY TIGGO 5X", "HONDA CITY");
        assertThat(ranking(PeriodType.LAST_7_DAYS, null, null, "days", "DESC"))
                .containsExactly("TOYOTA COROLLA", "HONDA CIVIC", "CAOA CHERY TIGGO 5X", "HONDA CITY");
    }

    @Test
    @DisplayName("filtros de dias e de vendas usam a coluna da janela escolhida")
    void windowFilters() {
        assertThat(ranking(PeriodType.LAST_7_DAYS, new BigDecimal("5"), null, "model", "ASC"))
                .containsExactly("TOYOTA COROLLA");
        assertThat(ranking(PeriodType.LAST_30_DAYS, new BigDecimal("5"), null, "model", "ASC"))
                .containsExactly("CAOA CHERY TIGGO 5X", "HONDA CITY", "HONDA CIVIC", "TOYOTA COROLLA");
        assertThat(ranking(PeriodType.LAST_7_DAYS, null, 4, "model", "ASC"))
                .containsExactly("TOYOTA COROLLA");
        assertThat(ranking(PeriodType.LAST_30_DAYS, null, 10, "model", "ASC"))
                .containsExactly("HONDA CIVIC", "TOYOTA COROLLA");
    }

    @Test
    @DisplayName("resposta traz média e volume da janela; sem venda → média nula")
    void responseCarriesWindowValues() {
        List<RankingItemResponse> items = new RankingService(repository, listingRepository)
                .getRanking("SP", PeriodType.LAST_7_DAYS, null, "CIVIC", null, null, null, null, null, null,
                        null, null, null, null, 0, 20).content();
        assertThat(items).singleElement().satisfies(item -> {
            assertThat(item.avgDaysOnMarket()).isEqualByComparingTo("4");
            assertThat(item.salesVolume()).isEqualTo(3);
        });

        RankingItemResponse city = new RankingService(repository, listingRepository)
                .getRanking("SP", PeriodType.LAST_7_DAYS, null, "HONDA CITY", null, null, null, null, null, null,
                        null, null, null, null, 0, 20).content().get(0);
        assertThat(city.avgDaysOnMarket()).isNull();
        assertThat(city.salesVolume()).isZero();
    }

    private List<String> ranking(PeriodType period, BigDecimal minDays, Integer minSales,
                                 String sortBy, String sortDirection) {
        return new RankingService(repository, listingRepository)
                .getRanking("SP", period, null, null, minDays, null, null, null, minSales, null, null, null,
                        sortBy, sortDirection, 0, 20)
                .content().stream().map(RankingItemResponse::brandModel).toList();
    }

    private List<String> models(String city, BigDecimal minPrice, BigDecimal maxPrice,
                                String brand, Integer minYear, Integer maxYear) {
        return repository.findByFilters("SP", false, city, null, null, null, null, minPrice, maxPrice,
                        brand, minYear, maxYear, PageRequest.of(0, 20, Sort.by("id.normalizedModel")))
                .map(m -> m.getId().getNormalizedModel())
                .getContent();
    }

    private void metric(String model, String location, String days, int sold30d, String price) {
        jdbc.update("""
                INSERT INTO model_market_metrics (normalized_model, location, average_days_on_lot_30d, sold_last_30_days,
                                                  ranking_score_30d, avg_price)
                VALUES (?, ?, ?, ?, ?, ?)""", model, location, new BigDecimal(days), sold30d,
                new BigDecimal(sold30d).divide(new BigDecimal(days).add(BigDecimal.valueOf(5)), 4, java.math.RoundingMode.HALF_UP),
                new BigDecimal(price));
    }

    /** Janela de 7d de um modelo já inserido (null = sem venda na janela). */
    private void week(String model, String days, int sold7d, String score) {
        jdbc.update("""
                UPDATE model_market_metrics SET average_days_on_lot_7d = ?, sold_last_7_days = ?, ranking_score_7d = ?
                 WHERE normalized_model = ? AND location = 'SP'""",
                days == null ? null : new BigDecimal(days), sold7d, new BigDecimal(score), model);
    }

    private void listing(String model, String location, String city, int year) {
        jdbc.update("""
                INSERT INTO listings (id, external_id, portal, normalized_model, price, location, city, vehicle_year,
                                      first_seen_at, last_seen_at)
                VALUES (gen_random_uuid(), gen_random_uuid()::text, 'TEST', ?, 100000, ?, ?, ?, now(), now())""",
                model, location, city, year);
    }
}
