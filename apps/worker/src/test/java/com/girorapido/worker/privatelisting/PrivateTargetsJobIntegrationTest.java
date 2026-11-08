package com.girorapido.worker.privatelisting;

import com.girorapido.worker.PostgresTestSupport;
import com.girorapido.worker.entity.PrivateListing;
import com.girorapido.worker.ingestion.CanonicalListing;
import com.girorapido.worker.repository.PrivateListingRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("jpa-test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(PrivateTargetsJob.class)
@TestPropertySource(properties = {"app.olx.ufs=SP,RJ", "app.olx.top-n=2"})
@DisplayName("PrivateTargetsJob — integração")
class PrivateTargetsJobIntegrationTest extends PostgresTestSupport {

    @Autowired private PrivateTargetsJob job;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private PrivateListingRepository listings;

    @Test
    @DisplayName("top N por UF configurada, só linha da UF inteira, 30 dias, ano > 0 e score > 0; ordem por score")
    void picksTopPerState() {
        metric("VOLKSWAGEN GOL", 2017, "SP", "", 30, "9.0");
        metric("FIAT UNO", 2015, "SP", "", 30, "8.0");
        metric("HONDA CIVIC", 2020, "SP", "", 30, "7.0");      // 3º: fora do top 2
        metric("TOYOTA COROLLA", 0, "SP", "", 30, "99.0");      // todos os anos: não é alvo
        metric("TOYOTA ETIOS", 2018, "SP", "Osasco", 30, "99.0"); // linha de cidade
        metric("TOYOTA YARIS", 2018, "SP", "", 7, "99.0");      // período de 7 dias
        metric("FORD KA", 2018, "SP", "", 30, "0");             // sem venda
        metric("CHEVROLET ONIX", 2022, "RJ", "", 30, "5.0");
        metric("RENAULT KWID", 2022, "MG", "", 30, "50.0");     // UF fora de OLX_UFS

        job.refreshWeekly();

        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT state, normalized_model, vehicle_year, rank FROM private_targets ORDER BY state, rank");
        assertThat(rows).extracting(r -> r.get("state") + "|" + r.get("normalized_model") + "|" + r.get("vehicle_year") + "|" + r.get("rank"))
                .containsExactly("RJ|CHEVROLET ONIX|2022|1", "SP|VOLKSWAGEN GOL|2017|1", "SP|FIAT UNO|2015|2");
    }

    @Test
    @DisplayName("troca a lista inteira e apaga os anúncios de quem saiu; os de alvos que ficaram permanecem")
    void replacesTargetsAndDropsListings() {
        metric("VOLKSWAGEN GOL", 2017, "SP", "", 30, "9.0");
        jdbc.update("INSERT INTO private_targets VALUES ('SP', 'FIAT UNO', 2015, 1, now() - interval '7 days')");
        listings.saveAndFlush(listing("1", "FIAT UNO", "FIAT", 2015));
        job.refreshWeekly();
        assertThat(listings.count()).isZero();

        listings.save(listing("2", "VOLKSWAGEN GOL", "VOLKSWAGEN", 2017));
        listings.flush();
        job.refreshWeekly(); // mesma lista: nada some
        assertThat(listings.count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM private_targets", Integer.class)).isEqualTo(1);
    }

    @Test
    @DisplayName("sem candidatos nas métricas: não toca em alvos nem anúncios")
    void emptyMetricsKeepsEverything() {
        jdbc.update("INSERT INTO private_targets VALUES ('SP', 'FIAT UNO', 2015, 1, now() - interval '7 days')");
        listings.save(listing("1", "FIAT UNO", "FIAT", 2015));
        listings.flush();

        job.refreshWeekly();

        assertThat(jdbc.queryForObject("SELECT count(*) FROM private_targets", Integer.class)).isEqualTo(1);
        assertThat(listings.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("refreshIfEmpty: só roda com a tabela vazia")
    void refreshIfEmpty() {
        metric("VOLKSWAGEN GOL", 2017, "SP", "", 30, "9.0");
        job.refreshIfEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM private_targets", Integer.class)).isEqualTo(1);

        metric("FIAT UNO", 2015, "SP", "", 30, "8.0");
        job.refreshIfEmpty(); // já tem lista: não recalcula no meio da semana
        assertThat(jdbc.queryForObject("SELECT count(*) FROM private_targets", Integer.class)).isEqualTo(1);
    }

    private void metric(String model, int year, String state, String city, int period, String score) {
        jdbc.update("""
                INSERT INTO model_market_metrics (normalized_model, vehicle_year, state, city, period_days, brand,
                                                  sold_count, ranking_score, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 10, ?::numeric, now())
                """, model, year, state, city, period, model.split(" ")[0], score);
    }

    private static PrivateListing listing(String id, String model, String brand, int year) {
        return PrivateListing.create(id, brand, model, new CanonicalListing(brand, null, "x", year, "x", "1.0", "MANUAL",
                "SP", "Osasco", BigDecimal.valueOf(30000), 50000, null, "https://sp.olx.com.br/" + id,
                null, Map.of()), Instant.parse("2026-11-03T10:00:00Z"));
    }
}
