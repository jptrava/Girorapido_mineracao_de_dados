package com.girorapido.worker.privatelisting;

import com.girorapido.worker.PostgresTestSupport;
import com.girorapido.worker.entity.PrivateListing;
import com.girorapido.worker.ingestion.CanonicalListing;
import com.girorapido.worker.privatelisting.fipe.FipeClient.FipeUnavailableException;
import com.girorapido.worker.privatelisting.fipe.FipeReferenceService;
import com.girorapido.worker.repository.PrivateListingRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("jpa-test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("OpportunityPricingJob — integração")
class OpportunityPricingJobIntegrationTest extends PostgresTestSupport {

    private static final Instant T1 = Instant.parse("2026-11-03T10:00:00Z");

    @Autowired private PrivateListingRepository listings;
    @Autowired private JdbcTemplate jdbc;

    /** FIPE de mentira: Track 73.315, Highline 101.245; qualquer outra versão não casa. */
    private static FipeReferenceService fakeFipe() {
        return new FipeReferenceService(null) {
            @Override
            public Optional<BigDecimal> referencePrice(String brand, String version, int year, String fuel) {
                if (version.startsWith("Polo Track")) return Optional.of(new BigDecimal("73315"));
                if (version.startsWith("Polo Highline")) return Optional.of(new BigDecimal("101245"));
                return Optional.empty();
            }
        };
    }

    @Test
    @DisplayName("grava a FIPE da versão de cada anúncio: Track e Highline do mesmo modelo e ano não dividem referência")
    void pricesByVersion() {
        listings.save(listing("1", "Polo Track 1.0 Flex 12V 5P", 54600));
        listings.save(listing("2", "Polo Highline TSI 1.0 Flex 12V Aut.", 90000));
        listings.flush();

        assertThat(new OpportunityPricingJob(jdbc, fakeFipe()).run()).isEqualTo(2);

        assertThat(referenceOf("1")).isEqualByComparingTo("73315");
        assertThat(referenceOf("2")).isEqualByComparingTo("101245");
        assertThat(jdbc.queryForObject("SELECT reference_count FROM private_listings WHERE external_id = '1'", Integer.class)).isNull();
    }

    @Test
    @DisplayName("versão sem casamento fica SEM referência (limpa a antiga) e anúncio REMOVED não é tocado")
    void unmatchedHasNoReference() {
        listings.save(listing("3", "Polo Sense 1.0 170 TSI", 60000));
        listings.save(listing("4", "Polo Track 1.0 Flex 12V 5P", 54600));
        listings.flush();
        jdbc.update("UPDATE private_listings SET reference_price = 99999, reference_count = 12 WHERE external_id = '3'");
        jdbc.update("UPDATE private_listings SET status = 'REMOVED', removed_at = now() WHERE external_id = '4'");

        new OpportunityPricingJob(jdbc, fakeFipe()).run();

        assertThat(referenceOf("3")).isNull();
        assertThat(referenceOf("4")).isNull();
    }

    @Test
    @DisplayName("FIPE cai no meio da rodada: nada é inventado e o que não foi tratado fica como estava")
    void fipeDownKeepsPreviousState() {
        listings.save(listing("5", "Polo Track 1.0 Flex 12V 5P", 54600));
        listings.flush();
        jdbc.update("UPDATE private_listings SET reference_price = 70000 WHERE external_id = '5'");

        FipeReferenceService down = new FipeReferenceService(null) {
            @Override
            public Optional<BigDecimal> referencePrice(String brand, String version, int year, String fuel) {
                throw new FipeUnavailableException("FIPE respondeu HTTP 429", null);
            }
        };
        assertThat(new OpportunityPricingJob(jdbc, down).run()).isZero();

        assertThat(referenceOf("5")).isEqualByComparingTo("70000");
    }

    @Test
    @DisplayName("km de comparação: mediana das vendas das lojas (modelo + ano + UF); com menos de 3 vendas fica nula")
    void mileageReference() {
        listings.save(listing("6", "Polo Track 1.0 Flex 12V 5P", 54600));
        listings.flush();

        store("a", 30000);
        store("b", 40000);
        jdbc.update("UPDATE private_listings SET reference_mileage = 1");
        new OpportunityPricingJob(jdbc, fakeFipe()).run();
        assertThat(mileageOf("6")).isNull();

        store("c", 50000);
        store("d", 90000);
        new OpportunityPricingJob(jdbc, fakeFipe()).run();
        assertThat(mileageOf("6")).isEqualTo(45000); // mediana de 30, 40, 50 e 90 mil
    }

    private BigDecimal referenceOf(String externalId) {
        return jdbc.queryForObject("SELECT reference_price FROM private_listings WHERE external_id = ?", BigDecimal.class, externalId);
    }

    private Integer mileageOf(String externalId) {
        return jdbc.queryForObject("SELECT reference_mileage FROM private_listings WHERE external_id = ?", Integer.class, externalId);
    }

    /** Venda de loja (Webmotors) do mesmo modelo + ano + UF, nos últimos 30 dias. */
    private void store(String id, int mileage) {
        jdbc.update("""
                INSERT INTO listings (id, portal, external_id, normalized_model, vehicle_year, state, price, mileage,
                                      first_seen_at, last_seen_at, status, sold_at)
                VALUES (gen_random_uuid(), 'webmotors', ?, 'VOLKSWAGEN POLO', 2025, 'SP', 70000, ?,
                        now() - interval '20 days', now() - interval '5 days', 'SOLD', now() - interval '4 days')
                """, id, mileage);
    }

    private static PrivateListing listing(String id, String version, int price) {
        return PrivateListing.create(id, "VOLKSWAGEN", "VOLKSWAGEN POLO", new CanonicalListing("Volkswagen", null, version,
                2025, version, "1.0", "MANUAL", "SP", "Osasco", BigDecimal.valueOf(price), 40000, null,
                "https://sp.olx.com.br/" + id, null, Map.of("fuel", "Flex")), T1);
    }
}
