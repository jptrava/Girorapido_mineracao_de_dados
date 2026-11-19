package com.girorapido.worker.privatelisting;

import com.girorapido.worker.PostgresTestSupport;
import com.girorapido.worker.entity.PrivateListing;
import com.girorapido.worker.entity.PrivateListingStatus;
import com.girorapido.worker.entity.PrivateTarget;
import com.girorapido.worker.entity.PrivateTargetId;
import com.girorapido.worker.ingestion.CanonicalListing;
import com.girorapido.worker.repository.PrivateListingRepository;
import com.girorapido.worker.repository.PrivateTargetRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("jpa-test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("PrivateListing — entidade e repositórios")
class PrivateListingRepositoryIntegrationTest extends PostgresTestSupport {

    private static final Instant T1 = Instant.parse("2026-11-01T10:00:00Z");
    private static final Instant T2 = Instant.parse("2026-11-02T10:00:00Z");

    @Autowired private PrivateListingRepository listings;
    @Autowired private PrivateTargetRepository targets;

    @Test
    @DisplayName("create/observe: extras viram coluna, o resto vai para attributes; observe reativa e mantém first_seen_at")
    void createAndObserve() {
        PrivateListing l = PrivateListing.create("1", "VOLKSWAGEN", "VOLKSWAGEN POLO", canonical(54600, 2025), T1);
        listings.saveAndFlush(l);
        l.markRemoved(T1.plusSeconds(60));
        l.observe(canonical(52000, 2025), T2);
        listings.saveAndFlush(l);

        PrivateListing saved = listings.findForUpdate("1").orElseThrow();
        assertThat(saved.getStatus()).isEqualTo(PrivateListingStatus.ACTIVE);
        assertThat(saved.getRemovedAt()).isNull();
        assertThat(saved.getFirstSeenAt()).isEqualTo(T1);
        assertThat(saved.getLastSeenAt()).isEqualTo(T2);
        assertThat(saved.getPrice()).isEqualByComparingTo("52000");
        assertThat(saved.getNeighborhood()).isEqualTo("Jardim Paulista");
        assertThat(saved.getImageUrl()).isEqualTo("https://img.olx.com.br/a.webp");
        assertThat(saved.getAttributes()).containsEntry("hasAuction", false)
                .doesNotContainKeys("neighborhood", "imageUrl", "oldPrice");
    }

    @Test
    @DisplayName("troca por alvo: apaga só o que não voltou naquele alvo; alvo sem anúncios fica vazio")
    void targetRotation() {
        listings.save(PrivateListing.create("1", "VOLKSWAGEN", "VOLKSWAGEN POLO", canonical(50000, 2025), T1));
        listings.save(PrivateListing.create("2", "VOLKSWAGEN", "VOLKSWAGEN POLO", canonical(51000, 2025), T1));
        listings.save(PrivateListing.create("3", "VOLKSWAGEN", "VOLKSWAGEN POLO", canonical(40000, 2020), T1));
        listings.flush();

        listings.deleteTargetListingsNotIn("SP", "VOLKSWAGEN POLO", 2025, List.of("1"));
        assertThat(listings.findAll()).extracting(PrivateListing::getExternalId).containsExactlyInAnyOrder("1", "3");

        listings.deleteTargetListings("SP", "VOLKSWAGEN POLO", 2025);
        assertThat(listings.findAll()).extracting(PrivateListing::getExternalId).containsExactly("3");
    }

    @Test
    @DisplayName("alvo que saiu do top 30: seus anúncios são apagados, os dos alvos atuais ficam")
    void deleteWithoutTarget() {
        targets.saveAndFlush(new PrivateTarget(new PrivateTargetId("SP", "VOLKSWAGEN POLO", 2025), 1, T1));
        listings.save(PrivateListing.create("1", "VOLKSWAGEN", "VOLKSWAGEN POLO", canonical(50000, 2025), T1));
        listings.save(PrivateListing.create("2", "FIAT", "FIAT UNO", canonical(20000, 2015), T1));
        listings.flush();

        assertThat(listings.deleteWithoutTarget()).isEqualTo(1);
        assertThat(listings.findAll()).extracting(PrivateListing::getExternalId).containsExactly("1");
        assertThat(targets.existsTarget("SP", "VOLKSWAGEN POLO", 2025)).isTrue();
        assertThat(targets.existsTarget("SP", "FIAT UNO", 2015)).isFalse();
    }

    private static CanonicalListing canonical(int price, int year) {
        return new CanonicalListing("VOLKSWAGEN", "POLO", "Polo Track 1.0", year, "Polo Track 1.0 Flex 12V 5P",
                "1.0", "MANUAL", "SP", "Itapevi", BigDecimal.valueOf(price), 51000, null,
                "https://sp.olx.com.br/x-1", Instant.parse("2026-10-30T00:00:00Z"),
                Map.of("neighborhood", "Jardim Paulista", "imageUrl", "https://img.olx.com.br/a.webp",
                        "oldPrice", BigDecimal.valueOf(57500), "hasAuction", false));
    }
}
