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
        insert(n, city, status, lotStartDaysAgo, soldDaysAgo, price, ghost, "{}", true);
    }

    private void insert(int n, String city, String status, int lotStartDaysAgo, Integer soldDaysAgo,
                        int price, boolean ghost, String attributesJson) {
        insert(n, city, status, lotStartDaysAgo, soldDaysAgo, price, ghost, attributesJson, true);
    }

    /** {@code withPublishedAt = false} simula anúncio cujo detalhe falhou: só first_seen_at. */
    private void insert(int n, String city, String status, int lotStartDaysAgo, Integer soldDaysAgo,
                        int price, boolean ghost, String attributesJson, boolean withPublishedAt) {
        jdbc.update("""
                INSERT INTO listings (id, portal, external_id, brand, model, normalized_model, vehicle_year,
                                      state, city, price, published_at, first_seen_at, last_seen_at, status,
                                      sold_at, is_ghost, attributes)
                VALUES (gen_random_uuid(), 'test', ?, 'VOLKSWAGEN', 'GOL', 'VOLKSWAGEN GOL', 2017, 'SP', ?, ?,
                        CASE WHEN ? THEN now() - make_interval(days => ?) END,
                        now() - make_interval(days => ?), now() - make_interval(days => ?), ?,
                        now() - make_interval(days => CAST(? AS integer)), ?, CAST(? AS jsonb))
                """,
                "G-" + n, city, price, withPublishedAt, lotStartDaysAgo, lotStartDaysAgo,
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
    @DisplayName("Regra 3 (anti-feirão): permanência <= 4 dias não conta como venda; > 4 dias conta")
    void antiFeirao_discardsFourDaysOrLess() {
        insertGoldenDataset();
        // 1 dia de pátio: erro de cadastro ou duplicidade
        insert(103, "Campinas", "SOLD", 2, 1, 35000, false);
        // exatamente 4 dias de pátio (borda): feirão de fim de semana, fora
        insert(104, "Campinas", "SOLD", 5, 1, 36000, false);

        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("active_count")).isEqualTo(2);
        assertThat(r.get("new_count")).isEqualTo(5);           // #1, #3, #7 + #103, #104 (entraram no mercado)
        assertThat(r.get("sold_count")).isEqualTo(3);          // #3 (5 dias), #4, #5; #103 e #104 descartados
        assertDecimal(r, "avg_days_on_lot", "15.00");          // média não contaminada
        assertDecimal(r, "avg_price_sold", "44000.00");
    }

    @Test
    @DisplayName("Regra 4: saída detectada mais de 108 h após o último visto não conta como venda")
    void detectionWindow_discardsUncertainSoldAt() {
        insertGoldenDataset();
        // 15 dias de pátio nos dois; só muda a distância entre o último visto no ar e a detecção da saída
        insert(107, "Campinas", "SOLD", 20, 5, 44000, false);  // janela de 100 h: conta
        insert(108, "Campinas", "SOLD", 20, 5, 99000, false);  // janela de 120 h: saída imprecisa, fora
        jdbc.update("UPDATE listings SET last_seen_at = sold_at - INTERVAL '100 hours' WHERE external_id = 'G-107'");
        jdbc.update("UPDATE listings SET last_seen_at = sold_at - INTERVAL '120 hours' WHERE external_id = 'G-108'");

        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("active_count")).isEqualTo(2);        // #108 não volta para o estoque
        assertThat(r.get("sold_count")).isEqualTo(4);          // #3, #4, #5 + #107
        assertDecimal(r, "avg_days_on_lot", "15.00");          // (5 + 10 + 30 + 15) / 4
        assertDecimal(r, "avg_price_sold", "44000.00");        // #108 (99k) não contamina
    }

    @Test
    @DisplayName("Regra 2: venda sem published_at não conta como venda nem entra no giro")
    void soldWithoutPublishedAt_isNotASale() {
        insertGoldenDataset();
        // 20 dias desde a primeira coleta, mas sem data real de publicação
        insert(105, "Campinas", "SOLD", 25, 5, 38000, false, "{}", false);

        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("sold_count")).isEqualTo(3);          // #3, #4, #5 (ignora #105)
        assertDecimal(r, "avg_days_on_lot", "15.00");
        assertDecimal(r, "median_days_on_lot", "10.00");
        assertDecimal(r, "avg_price_sold", "44000.00");
    }

    @Test
    @DisplayName("Ativo sem published_at continua no estoque (idade pelo first_seen_at)")
    void activeWithoutPublishedAt_staysInStock() {
        insertGoldenDataset();
        insert(106, "Campinas", "ACTIVE", 2, null, 48000, false, "{}", false);

        job.calculateMarketMetrics();

        Map<String, Object> r = row(2017, "Campinas", 30);
        assertThat(r.get("active_count")).isEqualTo(3);        // #1, #2 + #106
        assertThat(r.get("sold_count")).isEqualTo(3);
        assertDecimal(r, "median_stock_age_days", "10.00");    // idades 2, 10, 40
        assertDecimal(r, "median_price_active", "48000.00");   // preços 40k, 48k, 50k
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
