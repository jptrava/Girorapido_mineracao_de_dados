package com.girorapido.worker.entity;

import com.girorapido.worker.dto.RawListingPayload;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.*;

/**
 * Testes unitários de {@link DealerListing}.
 *
 * <p>Não precisa de Spring Context — cobre apenas a lógica de domínio pura.
 */
@DisplayName("DealerListing – unitário")
class DealerListingTest {

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    private static final Instant FIRST_SEEN = Instant.parse("2026-01-10T10:00:00Z");

    private DealerListing newListing() {
        return DealerListing.create(
                "ext-001",
                "olx",
                "VW Gol 1.0",
                new BigDecimal("35000.00"),
                "São Paulo - SP",
                FIRST_SEEN
        );
    }

    // ------------------------------------------------------------------ //
    //  create()                                                            //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("create(): campos são preenchidos corretamente")
    void create_setsAllFields() {
        DealerListing listing = newListing();

        assertThat(listing.getExternalId()).isEqualTo("ext-001");
        assertThat(listing.getPortal()).isEqualTo("olx");
        assertThat(listing.getNormalizedModel()).isEqualTo("VW Gol 1.0");
        assertThat(listing.getPrice()).isEqualByComparingTo("35000.00");
        assertThat(listing.getLocation()).isEqualTo("São Paulo - SP");
        assertThat(listing.getFirstSeenAt()).isEqualTo(FIRST_SEEN);
        assertThat(listing.getLastSeenAt()).isEqualTo(FIRST_SEEN);
    }

    @Test
    @DisplayName("create(): status inicial é ACTIVE")
    void create_statusIsActive() {
        assertThat(newListing().getStatus()).isEqualTo(ListingStatus.ACTIVE);
    }

    @Test
    @DisplayName("create(): isGhost inicia como false")
    void create_isGhostIsFalse() {
        assertThat(newListing().isGhost()).isFalse();
    }

    @Test
    @DisplayName("create(): sold_at inicia como null")
    void create_soldAtIsNull() {
        assertThat(newListing().getSoldAt()).isNull();
    }

    @Test
    @DisplayName("create(): firstSeenAt e lastSeenAt iguais ao seenAt passado")
    void create_firstAndLastSeenAreSameAsSeenAt() {
        DealerListing listing = newListing();
        assertThat(listing.getFirstSeenAt()).isEqualTo(listing.getLastSeenAt());
    }

    // ------------------------------------------------------------------ //
    //  updateFrom()                                                        //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("updateFrom(): atualiza modelo, preço, localização e lastSeenAt")
    void updateFrom_updatesRelevantFields() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(86400); // +1 dia

        RawListingPayload payload = new RawListingPayload(
                "ext-001",
                "olx",
                "VW Gol 1.6",          // modelo mudou
                new BigDecimal("37500.00"), // preço subiu
                "Campinas - SP",           // localização mudou
                updatedAt
        );

        listing.updateFrom(payload, updatedAt);

        assertThat(listing.getNormalizedModel()).isEqualTo("VW Gol 1.6");
        assertThat(listing.getPrice()).isEqualByComparingTo("37500.00");
        assertThat(listing.getLocation()).isEqualTo("Campinas - SP");
        assertThat(listing.getLastSeenAt()).isEqualTo(updatedAt);
    }

    @Test
    @DisplayName("updateFrom(): NÃO altera firstSeenAt")
    void updateFrom_doesNotChangeFirstSeenAt() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(3600);

        RawListingPayload payload = new RawListingPayload(
                "ext-001", "olx", "VW Gol 1.6",
                new BigDecimal("36000.00"), "RJ", updatedAt
        );

        listing.updateFrom(payload, updatedAt);

        assertThat(listing.getFirstSeenAt()).isEqualTo(FIRST_SEEN);
    }

    @Test
    @DisplayName("updateFrom(): NÃO altera status")
    void updateFrom_doesNotChangeStatus() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(3600);

        RawListingPayload payload = new RawListingPayload(
                "ext-001", "olx", "Novo Modelo",
                new BigDecimal("40000.00"), "RJ", updatedAt
        );

        listing.updateFrom(payload, updatedAt);

        assertThat(listing.getStatus()).isEqualTo(ListingStatus.ACTIVE);
    }

    @Test
    @DisplayName("updateFrom(): NÃO altera isGhost")
    void updateFrom_doesNotChangeIsGhost() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(3600);

        RawListingPayload payload = new RawListingPayload(
                "ext-001", "olx", "Novo Modelo",
                new BigDecimal("40000.00"), "RJ", updatedAt
        );

        listing.updateFrom(payload, updatedAt);

        assertThat(listing.isGhost()).isFalse();
    }
}
