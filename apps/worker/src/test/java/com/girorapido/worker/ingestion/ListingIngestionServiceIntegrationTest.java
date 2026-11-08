package com.girorapido.worker.ingestion;

import com.girorapido.worker.PostgresTestSupport;
import com.girorapido.worker.catalog.VehicleCatalogService;
import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.ingestion.provider.WebmotorsAdapter;
import com.girorapido.worker.repository.DealerListingRepository;
import com.girorapido.worker.repository.ListingPriceHistoryRepository;
import com.girorapido.worker.repository.VehicleModelRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Regras de status do anúncio (docs/dados.md, seção 2.8) contra um Postgres real. */
@DataJpaTest
@ActiveProfiles("jpa-test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({ListingIngestionService.class, VehicleCatalogService.class, WebmotorsAdapter.class,
        com.girorapido.worker.ingestion.provider.OlxAdapter.class, com.girorapido.worker.privatelisting.PrivateListingService.class})
@DisplayName("ListingIngestionService — integração")
class ListingIngestionServiceIntegrationTest extends PostgresTestSupport {

    private static final String ID = "WM-1";
    private static final Instant T1 = Instant.parse("2026-09-01T10:00:00Z");
    private static final Instant T2 = Instant.parse("2026-09-02T10:00:00Z");
    private static final Instant T3 = Instant.parse("2026-09-03T10:00:00Z");
    private static final Instant T4 = Instant.parse("2026-09-04T10:00:00Z");

    @Autowired private ListingIngestionService service;
    @Autowired private DealerListingRepository listingRepository;
    @Autowired private ListingPriceHistoryRepository priceHistoryRepository;
    @Autowired private VehicleModelRepository vehicleModelRepository;
    @Autowired private TestEntityManager entityManager;

    @Test
    @DisplayName("observed novo: cria ACTIVE, alimenta o catálogo e grava o preço inicial")
    void observed_new_createsListing() {
        service.process(observed(T1, 50000, "\"2026-08-25T00:00:00Z\""));

        DealerListing l = listing();
        assertThat(l.getPortal()).isEqualTo("webmotors");
        assertThat(l.getStatus()).isEqualTo(ListingStatus.ACTIVE);
        assertThat(l.getNormalizedModel()).isEqualTo("VOLKSWAGEN GOL");
        assertThat(l.getBrand()).isEqualTo("VOLKSWAGEN");
        assertThat(l.getEngine()).isEqualTo("1.0");
        assertThat(l.getFirstSeenAt()).isEqualTo(T1);
        assertThat(l.getPublishedAt()).isEqualTo(Instant.parse("2026-08-25T00:00:00Z"));
        assertThat(l.getAttributes()).containsEntry("fipePercent", 95);
        assertThat(priceHistoryRepository.count()).isEqualTo(1);
        assertThat(vehicleModelRepository.findAll()).extracting("normalized").contains("VOLKSWAGEN GOL");
    }

    @Test
    @DisplayName("observed com preço novo: atualiza preço e acrescenta histórico; mesmo preço não acrescenta")
    void observed_priceChange_recordsHistory() {
        service.process(observed(T1, 50000, null));
        service.process(observed(T2, 50000, null));
        service.process(observed(T3, 47500, null));

        assertThat(listing().getPrice()).isEqualByComparingTo("47500");
        assertThat(listing().getLastSeenAt()).isEqualTo(T3);
        assertThat(priceHistoryRepository.count()).isEqualTo(2);
    }

    @Test
    @DisplayName("observed reprocessado (mesmo evento): idempotente")
    void observed_reprocessed_isIdempotent() {
        service.process(observed(T1, 50000, null));
        service.process(observed(T1, 50000, null));

        assertThat(listingRepository.count()).isEqualTo(1);
        assertThat(priceHistoryRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("observed atrasado: não altera o estado, só preenche published_at ausente")
    void observed_late_onlyBackfillsPublishedAt() {
        service.process(observed(T2, 50000, null));
        service.process(observed(T1, 40000, "\"2026-08-20T00:00:00Z\""));

        DealerListing l = listing();
        assertThat(l.getPrice()).isEqualByComparingTo("50000");
        assertThat(l.getLastSeenAt()).isEqualTo(T2);
        assertThat(l.getPublishedAt()).isEqualTo(Instant.parse("2026-08-20T00:00:00Z"));
    }

    @Test
    @DisplayName("removed: marca SOLD com sold_at = observedAt; removed repetido é idempotente")
    void removed_marksSold() {
        service.process(observed(T1, 50000, null));
        service.process(event(StreamEnvelope.REMOVED, T2));
        service.process(event(StreamEnvelope.REMOVED, T3));

        assertThat(listing().getStatus()).isEqualTo(ListingStatus.SOLD);
        assertThat(listing().getSoldAt()).isEqualTo(T2);
    }

    @Test
    @DisplayName("removed mais antigo que a última observação: ignorado")
    void removed_olderThanLastSeen_isIgnored() {
        service.process(observed(T2, 50000, null));
        service.process(event(StreamEnvelope.REMOVED, T1));

        assertThat(listing().getStatus()).isEqualTo(ListingStatus.ACTIVE);
    }

    @Test
    @DisplayName("observed depois de SOLD: reativa (falso positivo do checker)")
    void observed_afterSold_reactivates() {
        service.process(observed(T1, 50000, null));
        service.process(event(StreamEnvelope.REMOVED, T2));
        service.process(observed(T3, 50000, null));

        assertThat(listing().getStatus()).isEqualTo(ListingStatus.ACTIVE);
        assertThat(listing().getSoldAt()).isNull();
    }

    @Test
    @DisplayName("alive: atualiza last_seen_at e reativa SOLD; alive atrasado é ignorado")
    void alive_updatesHeartbeatAndReactivates() {
        service.process(observed(T1, 50000, null));
        service.process(event(StreamEnvelope.REMOVED, T2));

        service.process(event(StreamEnvelope.ALIVE, T3));
        service.process(event(StreamEnvelope.ALIVE, T2));

        DealerListing l = listing();
        assertThat(l.getStatus()).isEqualTo(ListingStatus.ACTIVE);
        assertThat(l.getLastSeenAt()).isEqualTo(T3);
    }

    @Test
    @DisplayName("ghost: marcado quando não visto; volta ao normal quando visto de novo")
    void ghost_isClearedWhenSeenAgain() {
        service.process(observed(T1, 50000, null));
        entityManager.flush();

        assertThat(listingRepository.markGhostsNotSeenSince(T2)).isEqualTo(1);
        entityManager.clear();
        assertThat(listing().isGhost()).isTrue();

        service.process(event(StreamEnvelope.ALIVE, T3));
        assertThat(listing().isGhost()).isFalse();
    }

    @Test
    @DisplayName("alive/removed de anúncio desconhecido: ignorados")
    void events_forUnknownListing_areIgnored() {
        service.process(event(StreamEnvelope.ALIVE, T1));
        service.process(event(StreamEnvelope.REMOVED, T1));

        assertThat(listingRepository.count()).isZero();
    }

    @Test
    @DisplayName("backfill do enricher: preenche published_at ausente, não sobrescreve e não cria anúncio")
    void backfill_onlyFillsMissingPublishedAt() {
        service.process(observed(T1, 50000, null));
        service.process(backfill("2026-08-20T00:00:00Z"));

        DealerListing l = listing();
        assertThat(l.getPublishedAt()).isEqualTo(Instant.parse("2026-08-20T00:00:00Z"));
        assertThat(l.getPrice()).isEqualByComparingTo("50000");
        assertThat(l.getLastSeenAt()).isEqualTo(T1);

        service.process(backfill("2026-08-25T00:00:00Z"));
        assertThat(listing().getPublishedAt()).isEqualTo(Instant.parse("2026-08-20T00:00:00Z"));

        entityManager.clear();
        listingRepository.deleteAll();
        service.process(backfill("2026-08-20T00:00:00Z"));
        assertThat(listingRepository.count()).isZero();
    }

    @Test
    @DisplayName("provedor sem adapter ou tipo desconhecido: IllegalArgumentException (DLQ)")
    void invalidEnvelope_throws() {
        StreamEnvelope unknownProvider = new StreamEnvelope(1, "icarros", StreamEnvelope.OBSERVED, ID, T1, "{}");
        StreamEnvelope unknownType = new StreamEnvelope(1, "webmotors", "listing.qualquer", ID, T1, null);

        assertThatThrownBy(() -> service.process(unknownProvider)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.process(unknownType)).isInstanceOf(IllegalArgumentException.class);
    }

    // ------------------------------------------------------------------ //

    private DealerListing listing() {
        return listingRepository.findByPortalAndExternalId("webmotors", ID).orElseThrow();
    }

    private static StreamEnvelope event(String type, Instant observedAt) {
        return new StreamEnvelope(1, "webmotors", type, ID, observedAt, null);
    }

    private static StreamEnvelope backfill(String publishedAt) {
        String payload = """
                {"externalId": "%s", "portal": "Webmotors", "publishedAt": "%s",
                 "url": "https://www.webmotors.com.br/comprar/vw/gol/1"}
                """.formatted(ID, publishedAt);
        return new StreamEnvelope(1, "webmotors", StreamEnvelope.OBSERVED, ID, T4, payload);
    }

    private static StreamEnvelope observed(Instant observedAt, int price, String publishedAtJson) {
        String payload = """
                {"externalId": "%s", "brand": "Volkswagen", "model": "Gol",
                 "version": "1.0 12V MPI TOTALFLEX TRENDLINE 4P MANUAL", "yearModel": 2017,
                 "price": %d, "location": "SP", "city": "Campinas", "odometer": 90000,
                 "publishedAt": %s, "fipePercent": 95, "transmission": "Manual",
                 "sellerName": "Loja X", "url": "https://www.webmotors.com.br/comprar/vw/gol/1"}
                """.formatted(ID, price, publishedAtJson == null ? "null" : publishedAtJson);
        return new StreamEnvelope(1, "webmotors", StreamEnvelope.OBSERVED, ID, observedAt, payload);
    }
}
