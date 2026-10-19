package com.girorapido.worker.metrics;

import com.girorapido.worker.PostgresTestSupport;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * SQL do read model contra o golden dataset de docs/dados.md, seção 2.10
 * (resultados calculados à mão). Todas as linhas: VOLKSWAGEN GOL 2017, SP.
 */
@DataJpaTest
@ActiveProfiles("jpa-test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(GiroEngineJob.class)
@DisplayName("GiroEngineJob — integração (golden dataset)")
class GiroEngineJobIntegrationTest extends PostgresTestSupport {

    @Autowired private GiroEngineJob job;
    @Autowired private JdbcTemplate jdbc;

    /** # | cidade | status | lot_start (dias atrás) | sold_at (dias atrás) | preço | ghost. */
    private void insertGoldenDataset() {
        insert(1, "Campinas", "ACTIVE", 10, null, 40000, false);
        insert(2, "Campinas", "ACTIVE", 40, null, 50000, false);
        insert(3, "Campinas", "SOLD", 6, 1, 42000, false);    // venda em 7d e 30d, 5 dias de pátio
        insert(4, "Campinas", "SOLD", 35, 25, 44000, false);  // venda só em 30d, 10 dias
        insert(5, "Campinas", "SOLD", 50, 20, 46000, false);  // venda só em 30d, 30 dias
        insert(6, null, "ACTIVE", 3, null, 60000, false);     // sem cidade: só na linha da UF
        insert(7, "Campinas", "SOLD", 1, 2, 1, false);        // duração negativa: fora das vendas
        insert(8, "Campinas", "ACTIVE", 5, null, 99000, true); // ghost: fora do universo
        insert(9, "Campinas", "SOLD", 90, 60, 30000, false);  // venda fora da janela
    }

    private void insert(int n, String city, String status, int lotStartDaysAgo, Integer soldDaysAgo,
                        int price, boolean ghost) {
        insert(n, city, status, lotStartDaysAgo, soldDaysAgo, price, ghost, "{}");
    }

    private void insert(int n, String city, String status, int lotStartDaysAgo, Integer soldDaysAgo,
                        int price, boolean ghost, String attributesJson) {
        jdbc.update("""
                INSERT INTO listings (id, portal, external_id, brand, model, normalized_model, vehicle_year,
                                      state, city, price, first_seen_at, last_seen_at, status, sold_at, is_ghost, attributes)
                VALUES (gen_random_uuid(), 'test', ?, 'VOLKSWAGEN', 'GOL', 'VOLKSWAGEN GOL', 2017, 'SP', ?, ?,
                        now() - make_interval(days => ?), now() - make_interval(days => ?), ?,
                        now() - make_interval(days => CAST(? AS integer)), ?, CAST(? AS jsonb))
                """,
                "G-" + n, city, price, lotStartDaysAgo,
                soldDaysAgo == null ? lotStartDaysAgo : Math.min(lotStartDaysAgo, soldDaysAgo),
                status, soldDaysAgo, ghost, attributesJson);
    }

    private Map<String, Object> row(int year, String city, int period) {
        return jdbc.queryForMap("""
                SELECT * FROM model_market_metrics
                 WHERE normalized_model = 'VOLKSWAGEN GOL' AND vehicle_year = ? AND state = 'SP'
                   AND city = ? AND period_days = ?
                """, year, city, period);
    }

    @Test
    @DisplayName("Campinas, 30 dias")
    void campinas30d() {
        insertGoldenDataset();
        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("active_count")).isEqualTo(2);
        assertThat(r.get("new_count")).isEqualTo(3);           // #1, #3, #7
        assertThat(r.get("sold_count")).isEqualTo(3);          // #3, #4, #5
        assertDecimal(r, "avg_days_on_lot", "15.00");
        assertDecimal(r, "median_days_on_lot", "10.00");
        assertDecimal(r, "median_stock_age_days", "25.00");
        assertDecimal(r, "median_price_active", "45000.00");
        assertDecimal(r, "avg_price_sold", "44000.00");
        assertDecimal(r, "ranking_score", "0.1500");
        assertThat(r.get("brand")).isEqualTo("VOLKSWAGEN");
    }

    @Test
    @DisplayName("Campinas, 7 dias")
    void campinas7d() {
        insertGoldenDataset();
        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 7);
        assertThat(r.get("active_count")).isEqualTo(2);
        assertThat(r.get("new_count")).isEqualTo(2);           // #3, #7
        assertThat(r.get("sold_count")).isEqualTo(1);          // #3
        assertDecimal(r, "avg_days_on_lot", "5.00");
        assertDecimal(r, "ranking_score", "0.1000");
    }

    @Test
    @DisplayName("linha da UF (city = ''): inclui o anúncio sem cidade")
    void stateRow30d() {
        insertGoldenDataset();
        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "", 30);
        assertThat(r.get("active_count")).isEqualTo(3);        // #1, #2, #6
        assertThat(r.get("new_count")).isEqualTo(4);           // + #6
        assertThat(r.get("sold_count")).isEqualTo(3);
        assertDecimal(r, "median_price_active", "50000.00");
    }

    @Test
    @DisplayName("nível modelo (vehicle_year = 0) e regras de linha")
    void modelLevelAndRowRules() {
        insertGoldenDataset();
        job.calculateMarketMetrics();

        // Com um único ano no dataset, "todos os anos" = o próprio 2017.
        assertThat(row(0, "Campinas", 30)).usingRecursiveComparison()
                .ignoringFields("vehicle_year").isEqualTo(row(2017, "Campinas", 30));
        assertThat(row(0, "", 7)).usingRecursiveComparison()
                .ignoringFields("vehicle_year").isEqualTo(row(2017, "", 7));

        // 2 períodos × 2 grãos de ano × (Campinas + UF) = 8 linhas; nenhuma com cidade nula.
        assertThat(jdbc.queryForObject("SELECT count(*) FROM model_market_metrics", Integer.class)).isEqualTo(8);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM model_market_metrics WHERE city IS NULL", Integer.class))
                .isZero();
    }

    @Test
    @DisplayName("Regra Híbrida 1: leilões (auction: true) são completamente expurgados das métricas")
    void hybridRule_excludesAuctionsByMetadata() {
        insertGoldenDataset();
        // Anúncio de leilão ativo (preço baixo típico de leilão)
        insert(101, "Campinas", "ACTIVE", 5, null, 25000, false, "{\"auction\": true}");
        // Anúncio de leilão vendido (duração 15 dias)
        insert(102, "Campinas", "SOLD", 20, 5, 27000, false, "{\"auction\": true}");

        job.calculateMarketMetrics();

        // As métricas de Campinas 30d devem permanecer exatamente iguais ao golden dataset
        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("active_count")).isEqualTo(2); // #1, #2 (ignora #101)
        assertThat(r.get("sold_count")).isEqualTo(3);   // #3, #4, #5 (ignora #102)
        assertDecimal(r, "avg_days_on_lot", "15.00");
        assertDecimal(r, "median_price_active", "45000.00");
        assertDecimal(r, "avg_price_sold", "44000.00");
    }

    @Test
    @DisplayName("Regra Híbrida 2: remoção prematura (< 3 dias) é tratada como ruído operacional e descartada de is_sold")
    void hybridRule_discardsPrematureRemovalFromSoldCount() {
        insertGoldenDataset();
        // Anúncio publicado há 2 dias e baixado há 1 dia (apenas 1 dia de pátio: erro de cadastro ou duplicidade)
        insert(103, "Campinas", "SOLD", 2, 1, 35000, false);

        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("active_count")).isEqualTo(2);
        assertThat(r.get("new_count")).isEqualTo(4);           // #1, #3, #7 + #103 (entrou no mercado)
        assertThat(r.get("sold_count")).isEqualTo(3);          // #3, #4, #5 (#103 foi descartado pelo corte < 3d)
        assertDecimal(r, "avg_days_on_lot", "15.00");          // média não foi contaminada por 1 dia de giro
        assertDecimal(r, "avg_price_sold", "44000.00");
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    @DisplayName("base vazia: rodada desfeita, read model anterior preservado")
    void emptyBase_keepsPreviousMetrics() {
        try {
            jdbc.update("""
                    INSERT INTO model_market_metrics (normalized_model, vehicle_year, state, city, period_days,
                                                      brand, updated_at)
                    VALUES ('FIAT STRADA', 2020, 'SP', '', 30, 'FIAT', now())
                    """);

            job.calculateMarketMetrics();

            assertThat(jdbc.queryForObject("SELECT count(*) FROM model_market_metrics", Integer.class)).isEqualTo(1);
        } finally {
            jdbc.update("DELETE FROM model_market_metrics");
        }
    }

    private static void assertDecimal(Map<String, Object> row, String column, String expected) {
        assertThat((BigDecimal) row.get(column)).isEqualByComparingTo(expected);
    }
}
