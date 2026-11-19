package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingDetailResponse;
import com.girorapido.api.ranking.dto.RankingFilters;
import com.girorapido.api.ranking.dto.RankingItemResponse;
import com.girorapido.api.ranking.dto.RankingOverviewResponse;
import com.girorapido.api.ranking.service.RankingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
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
 * Queries do ranking (JPQL do read model e do detalhe) contra Postgres real, schema via Flyway.
 * Passa pelo {@link RankingService} para validar também filtros, nível e ordenação.
 */
@DataJpaTest
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(RankingService.class)
@DisplayName("Ranking — integração (Postgres)")
class RankingRepositoryIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired RankingService service;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach
    void seed() {
        //      modelo            ano   cidade      dias  preço    vendas novos ativos score
        metric("HONDA CIVIC",    2021, "",          "10", "120000", 6, 3, 4, "0.40");
        metric("HONDA CIVIC",    2019, "",          "20", "95000",  2, 1, 3, "0.08");
        metric("HONDA CIVIC",    0,    "",          "13", "110000", 8, 4, 7, "0.44");
        metric("HONDA CIVIC",    2021, "Campinas",  "9",  "118000", 3, 1, 2, "0.21");
        metric("HONDA CITY",     2022, "",          null, "95000",  0, 2, 5, "0");
        metric("TOYOTA COROLLA", 2021, "",          "15", "130000", 5, 2, 1, "0.25");
        metric("TOYOTA COROLLA", 0,    "",          "15", "130000", 5, 2, 1, "0.25");
        metricState("HONDA CIVIC", 2021, "RJ", "12", "118000", 1);
        metric7d("HONDA CIVIC", 2021, "4", 2);

        listing("C1", "HONDA CIVIC", 2021, "Campinas", "125000", "ACTIVE", false);
        listing("C2", "HONDA CIVIC", 2021, "Campinas", "112000", "ACTIVE", false);
        listing("C3", "HONDA CIVIC", 2021, "São Paulo", "130000", "ACTIVE", false);
        listing("C4", "HONDA CIVIC", 2019, "Campinas", "90000", "ACTIVE", false);
        listing("C5", "HONDA CIVIC", 2021, "Campinas", "99000", "ACTIVE", true);  // ghost: fora
    }

    // ------------------------------------------------------------------ //
    //  Tabela                                                              //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("padrão: UF inteira, 30 dias, modelo + ano, ordenado por score")
    void defaults() {
        assertThat(rows(filters())).containsExactly(
                "HONDA CIVIC 2021", "TOYOTA COROLLA 2021", "HONDA CIVIC 2019", "HONDA CITY 2022");
    }

    @Test
    @DisplayName("level=model: só as linhas 'todos os anos'")
    void modelLevel() {
        assertThat(rows(filters("model", null, null, null, null, null))).containsExactly(
                "HONDA CIVIC 0", "TOYOTA COROLLA 0");
    }

    @Test
    @DisplayName("cidade, período e UF selecionam linhas diferentes do read model")
    void cityPeriodState() {
        assertThat(rows(filters(null, "Campinas", null, null, null, null))).containsExactly("HONDA CIVIC 2021");
        assertThat(service.getRanking(new RankingFilters("SP", null, PeriodType.LAST_7_DAYS, null, null, null,
                null, null, null, null, null, null, null), null, null, 0, 20).content())
                .extracting(RankingItemResponse::soldCount).containsExactly(2);
        assertThat(rows(new RankingFilters("RJ", null, null, null, null, null,
                null, null, null, null, null, null, null))).containsExactly("HONDA CIVIC 2021");
    }

    @Test
    @DisplayName("marca exata, busca parcial, ano, giro, preço e vendas")
    void filters_combined() {
        assertThat(rows(filters(null, null, "TOYOTA", null, null, null))).containsExactly("TOYOTA COROLLA 2021");
        assertThat(rows(filters(null, null, null, "civ", null, null)))
                .containsExactly("HONDA CIVIC 2021", "HONDA CIVIC 2019");
        assertThat(rows(filters(null, null, null, "civic 2021", null, null)))
                .containsExactly("HONDA CIVIC 2021");
        assertThat(rows(filters(null, null, null, "2021 honda civic", null, null)))
                .containsExactly("HONDA CIVIC 2021");
        assertThat(rows(new RankingFilters("SP", null, null, null, null, null, 2020, 2021,
                null, null, null, null, null))).containsExactly("HONDA CIVIC 2021", "TOYOTA COROLLA 2021");
        assertThat(rows(new RankingFilters("SP", null, null, null, null, null, null, null,
                null, new BigDecimal("12"), null, null, null))).containsExactly("HONDA CIVIC 2021");
        assertThat(rows(new RankingFilters("SP", null, null, null, null, null, null, null,
                null, null, new BigDecimal("100000"), null, 3))).containsExactly("HONDA CIVIC 2021", "TOYOTA COROLLA 2021");
    }

    @Test
    @DisplayName("ordenação por giro: nulos (sem venda) no final nas duas direções")
    void sort_nullsLast() {
        assertThat(rows(filters(), "days", "ASC")).last().isEqualTo("HONDA CITY 2022");
        assertThat(rows(filters(), "days", "DESC")).last().isEqualTo("HONDA CITY 2022");
        assertThat(rows(filters(), "days", "ASC").get(0)).isEqualTo("HONDA CIVIC 2021");
    }

    @Test
    @DisplayName("paginação: totalElements conta todas as linhas filtradas")
    void pagination() {
        var page = service.getRanking(filters(), null, null, 1, 3);
        assertThat(page.totalElements()).isEqualTo(4);
        assertThat(page.totalPages()).isEqualTo(2);
        assertThat(page.content()).hasSize(1);
        assertThat(page.content().get(0).position()).isEqualTo(4);
    }

    // ------------------------------------------------------------------ //
    //  Overview                                                            //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("overview: somas, médias ponderadas e matriz só com linhas que têm venda")
    void overview() {
        RankingOverviewResponse r = service.getOverview(filters());

        assertThat(r.rowCount()).isEqualTo(4);
        assertThat(r.activeCount()).isEqualTo(13);       // 4 + 3 + 5 + 1
        assertThat(r.soldCount()).isEqualTo(13);         // 6 + 2 + 0 + 5
        // (10×6 + 20×2 + 15×5) / 13 = 175 / 13
        assertThat(r.weightedAvgDaysOnLot()).isEqualByComparingTo("13.46");
        // (120000×4 + 95000×3 + 95000×5 + 130000×1) / 13
        assertThat(r.weightedAvgPriceActive()).isEqualByComparingTo("105384.62");
        assertThat(r.matrix()).extracting(RankingOverviewResponse.MatrixPoint::normalizedModel)
                .containsExactly("HONDA CIVIC", "TOYOTA COROLLA", "HONDA CIVIC");
        assertThat(r.top().vehicleYear()).isEqualTo(2021);
    }

    // ------------------------------------------------------------------ //
    //  Detalhe, cidades e marcas                                           //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("detalhe: métricas da linha, anúncios ativos da cidade (sem ghost) e outros anos")
    void detail_city() {
        RankingDetailResponse d = service.getDetail("SP", "HONDA CIVIC", 2021, "Campinas", PeriodType.LAST_30_DAYS);

        assertThat(d.metrics().soldCount()).isEqualTo(3);
        assertThat(d.listingsTotal()).isEqualTo(2);
        assertThat(d.listings()).extracting(l -> l.price().toBigInteger().intValue()).containsExactly(112000, 125000);
        assertThat(d.priceRange().min()).isEqualByComparingTo("112000");
        assertThat(d.priceRange().max()).isEqualByComparingTo("125000");
        assertThat(d.otherYears()).isEmpty();                    // Campinas só tem 2021 no read model
    }

    @Test
    @DisplayName("detalhe da UF e do nível modelo (year = 0: anúncios de todos os anos)")
    void detail_stateAndModelLevel() {
        RankingDetailResponse uf = service.getDetail("SP", "HONDA CIVIC", 2021, null, PeriodType.LAST_30_DAYS);
        assertThat(uf.listingsTotal()).isEqualTo(3);
        assertThat(uf.otherYears()).extracting(RankingDetailResponse.YearSummary::vehicleYear).containsExactly(2019);

        RankingDetailResponse all = service.getDetail("SP", "HONDA CIVIC", 0, null, PeriodType.LAST_30_DAYS);
        assertThat(all.listingsTotal()).isEqualTo(4);
        assertThat(all.otherYears()).extracting(RankingDetailResponse.YearSummary::vehicleYear)
                .containsExactly(2019, 2021);
    }

    @Test
    @DisplayName("cidades e marcas vêm do read model da UF")
    void citiesAndBrands() {
        assertThat(service.getCities("SP")).containsExactly("Campinas");
        assertThat(service.getBrands("SP")).containsExactly("HONDA", "TOYOTA");
        assertThat(service.getBrands("RJ")).containsExactly("HONDA");
    }

    // ------------------------------------------------------------------ //

    private static RankingFilters filters() {
        return filters(null, null, null, null, null, null);
    }

    private static RankingFilters filters(String level, String city, String brand, String search,
                                          Integer minYear, Integer maxYear) {
        return new RankingFilters("SP", city, null, level, search, brand, minYear, maxYear,
                null, null, null, null, null);
    }

    private List<String> rows(RankingFilters f) {
        return rows(f, null, null);
    }

    private List<String> rows(RankingFilters f, String sortBy, String direction) {
        return service.getRanking(f, sortBy, direction, 0, 20).content().stream()
                .map(i -> i.normalizedModel() + " " + i.vehicleYear())
                .toList();
    }

    private void metric(String model, int year, String city, String days, String price,
                        int sold, int news, int active, String score) {
        insertMetric(model, year, "SP", city, 30, days, price, sold, news, active, score);
    }

    private void metricState(String model, int year, String state, String days, String price, int sold) {
        insertMetric(model, year, state, "", 30, days, price, sold, 0, 1, "0.1");
    }

    private void metric7d(String model, int year, String days, int sold) {
        insertMetric(model, year, "SP", "", 7, days, "120000", sold, 0, 4, "0.22");
    }

    private void insertMetric(String model, int year, String state, String city, int period, String days,
                              String price, int sold, int news, int active, String score) {
        jdbc.update("""
                INSERT INTO model_market_metrics (normalized_model, vehicle_year, state, city, period_days, brand,
                    active_count, new_count, sold_count, avg_days_on_lot, median_days_on_lot,
                    avg_price_active, median_price_active, ranking_score, updated_at)
                VALUES (?, ?, ?, ?, ?, split_part(?, ' ', 1), ?, ?, ?, CAST(? AS numeric), CAST(? AS numeric),
                        CAST(? AS numeric), CAST(? AS numeric), CAST(? AS numeric), now())
                """, model, year, state, city, period, model, active, news, sold, days, days,
                price, price, score);
    }

    private void listing(String id, String model, int year, String city, String price, String status, boolean ghost) {
        jdbc.update("""
                INSERT INTO listings (id, portal, external_id, brand, model, normalized_model, vehicle_year,
                    state, city, price, first_seen_at, last_seen_at, status, is_ghost)
                VALUES (gen_random_uuid(), 'webmotors', ?, split_part(?, ' ', 1), split_part(?, ' ', 2), ?, ?,
                        'SP', ?, CAST(? AS numeric), now() - interval '5 days', now(), ?, ?)
                """, id, model, model, model, year, city, price, status, ghost);
    }
}
