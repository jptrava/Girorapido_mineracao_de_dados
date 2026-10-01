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

    /** Cria um listing com todos os campos opcionais preenchidos. */
    private DealerListing newListingWithOptionalFields() {
        RawListingPayload payload = new RawListingPayload(
                "ext-full", "webmotors", "Honda Civic LXR",
                new BigDecimal("95000.00"), "Rio de Janeiro - RJ", FIRST_SEEN,
                "Premium Motors", 45000, 2023, "https://webmotors.com.br/civic-123", null, "Honda", "Rio de Janeiro",
                "LXR 2.0 FLEXONE AUT.", "Automática"
        );
        return DealerListing.create(payload, "HONDA CIVIC", "Honda Honda Civic LXR", FIRST_SEEN);
    }

    private RawListingPayload payload(String model, BigDecimal price, String location, Instant seenAt) {
        return new RawListingPayload(
                "ext-001", "olx", model, price, location, seenAt,
                null, null, null, null, null, null, null, null, null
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

    @Test
    @DisplayName("create(): campos opcionais null quando não informados")
    void create_optionalFieldsAreNull_whenNotProvided() {
        DealerListing listing = newListing();
        assertThat(listing.getStore()).isNull();
        assertThat(listing.getMileage()).isNull();
        assertThat(listing.getVehicleYear()).isNull();
        assertThat(listing.getOriginalUrl()).isNull();
    }

    @Test
    @DisplayName("create(payload): campos opcionais preenchidos quando informados")
    void create_optionalFieldsAreSet_whenProvided() {
        DealerListing listing = newListingWithOptionalFields();
        assertThat(listing.getStore()).isEqualTo("Premium Motors");
        assertThat(listing.getMileage()).isEqualTo(45000);
        assertThat(listing.getVehicleYear()).isEqualTo(2023);
        assertThat(listing.getOriginalUrl()).isEqualTo("https://webmotors.com.br/civic-123");
        assertThat(listing.getNormalizedModel()).isEqualTo("HONDA CIVIC");
    }

    // ------------------------------------------------------------------ //
    //  create() — publishedAt                                              //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("create(): com publishedAt, firstSeenAt usa a data de publicação (não o seenAt)")
    void create_usesPublishedAt_asFirstSeenAt_whenProvided() {
        Instant publishedAt = FIRST_SEEN.minusSeconds(20 * 86400); // publicado 20 dias antes de ser visto

        RawListingPayload payload = new RawListingPayload(
                "ext-pub", "webmotors", "Honda Civic LXR",
                new BigDecimal("95000.00"), "Rio de Janeiro - RJ", FIRST_SEEN,
                null, null, null, null, publishedAt, null, null, null, null
        );

        DealerListing listing = DealerListing.create(payload, "HONDA CIVIC", "Honda Civic LXR", FIRST_SEEN);

        assertThat(listing.getFirstSeenAt()).isEqualTo(publishedAt);
        assertThat(listing.getLastSeenAt()).isEqualTo(FIRST_SEEN);
    }

    @Test
    @DisplayName("create(): sem publishedAt, firstSeenAt cai no fallback (seenAt)")
    void create_fallsBackToSeenAt_asFirstSeenAt_whenPublishedAtMissing() {
        RawListingPayload payload = new RawListingPayload(
                "ext-nopub", "webmotors", "Honda Civic LXR",
                new BigDecimal("95000.00"), "Rio de Janeiro - RJ", FIRST_SEEN,
                null, null, null, null, null, null, null, null, null
        );

        DealerListing listing = DealerListing.create(payload, "HONDA CIVIC", "Honda Civic LXR", FIRST_SEEN);

        assertThat(listing.getFirstSeenAt()).isEqualTo(FIRST_SEEN);
    }

    // ------------------------------------------------------------------ //
    //  updateFrom()                                                        //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("updateFrom(): atualiza modelo, preço, localização e lastSeenAt")
    void updateFrom_updatesRelevantFields() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(86400); // +1 dia

        listing.updateFrom(payload("VW Gol 1.6", new BigDecimal("37500.00"), "Campinas - SP", updatedAt),
                "VW Gol 1.6", "VW Gol 1.6", updatedAt);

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

        listing.updateFrom(payload("VW Gol 1.6", new BigDecimal("36000.00"), "RJ", updatedAt),
                "VW Gol 1.6", "VW Gol 1.6", updatedAt);

        assertThat(listing.getFirstSeenAt()).isEqualTo(FIRST_SEEN);
    }

    @Test
    @DisplayName("updateFrom(): NÃO altera status")
    void updateFrom_doesNotChangeStatus() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(3600);

        listing.updateFrom(payload("Novo Modelo", new BigDecimal("40000.00"), "RJ", updatedAt),
                "Novo Modelo", "Novo Modelo", updatedAt);

        assertThat(listing.getStatus()).isEqualTo(ListingStatus.ACTIVE);
    }

    @Test
    @DisplayName("updateFrom(): NÃO altera isGhost")
    void updateFrom_doesNotChangeIsGhost() {
        DealerListing listing = newListing();
        Instant updatedAt = FIRST_SEEN.plusSeconds(3600);

        listing.updateFrom(payload("Novo Modelo", new BigDecimal("40000.00"), "RJ", updatedAt),
                "Novo Modelo", "Novo Modelo", updatedAt);

        assertThat(listing.isGhost()).isFalse();
    }

    @Test
    @DisplayName("updateFrom(): campos opcionais são preservados quando payload não os envia")
    void updateFrom_preservesOptionalFields_whenPayloadHasNulls() {
        DealerListing listing = newListingWithOptionalFields();
        Instant updatedAt = FIRST_SEEN.plusSeconds(86400);

        // Payload sem campos opcionais (null)
        RawListingPayload update = new RawListingPayload(
                "ext-full", "webmotors", "Honda Civic",
                new BigDecimal("93000.00"), "Rio de Janeiro - RJ", updatedAt,
                null, null, null, null, null, null, null, null, null
        );

        listing.updateFrom(update, "HONDA CIVIC", "Honda Civic", updatedAt);

        // Campos opcionais devem manter os valores anteriores
        assertThat(listing.getStore()).isEqualTo("Premium Motors");
        assertThat(listing.getMileage()).isEqualTo(45000);
        assertThat(listing.getVehicleYear()).isEqualTo(2023);
        assertThat(listing.getOriginalUrl()).isEqualTo("https://webmotors.com.br/civic-123");
        // Campo obrigatório deve ter atualizado
        assertThat(listing.getPrice()).isEqualByComparingTo("93000.00");
    }

    @Test
    @DisplayName("updateFrom(): campos opcionais são atualizados quando payload os envia")
    void updateFrom_updatesOptionalFields_whenPayloadHasValues() {
        DealerListing listing = newListingWithOptionalFields();
        Instant updatedAt = FIRST_SEEN.plusSeconds(86400);

        RawListingPayload update = new RawListingPayload(
                "ext-full", "webmotors", "Honda Civic",
                new BigDecimal("93000.00"), "Rio de Janeiro - RJ", updatedAt,
                "Nova Loja", 48000, 2024, "https://webmotors.com.br/civic-456", null, null, "Rio de Janeiro",
                "TOURING 1.5 TURBO CVT", "Automática"
        );

        listing.updateFrom(update, "HONDA CIVIC", "Honda Civic", updatedAt);

        assertThat(listing.getStore()).isEqualTo("Nova Loja");
        assertThat(listing.getMileage()).isEqualTo(48000);
        assertThat(listing.getVehicleYear()).isEqualTo(2024);
        assertThat(listing.getOriginalUrl()).isEqualTo("https://webmotors.com.br/civic-456");
    }
}
