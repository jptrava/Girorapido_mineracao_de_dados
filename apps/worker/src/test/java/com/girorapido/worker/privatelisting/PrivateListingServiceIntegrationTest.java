package com.girorapido.worker.privatelisting;

import com.girorapido.worker.PostgresTestSupport;
import com.girorapido.worker.catalog.VehicleCatalogService;
import com.girorapido.worker.entity.PrivateListing;
import com.girorapido.worker.entity.PrivateListingStatus;
import com.girorapido.worker.entity.PrivateTarget;
import com.girorapido.worker.entity.PrivateTargetId;
import com.girorapido.worker.ingestion.ListingIngestionService;
import com.girorapido.worker.ingestion.StreamEnvelope;
import com.girorapido.worker.ingestion.provider.OlxAdapter;
import com.girorapido.worker.ingestion.provider.WebmotorsAdapter;
import com.girorapido.worker.repository.DealerListingRepository;
import com.girorapido.worker.repository.ListingPriceHistoryRepository;
import com.girorapido.worker.repository.PrivateListingRepository;
import com.girorapido.worker.repository.PrivateTargetRepository;
import com.girorapido.worker.repository.VehicleModelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Pipeline de particulares da OLX contra um Postgres real, entrando pelo {@link ListingIngestionService}. */
@DataJpaTest
@ActiveProfiles("jpa-test")
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({ListingIngestionService.class, PrivateListingService.class, OlxAdapter.class,
        VehicleCatalogService.class, WebmotorsAdapter.class})
@DisplayName("PrivateListingService — integração")
class PrivateListingServiceIntegrationTest extends PostgresTestSupport {

    private static final Instant T1 = Instant.parse("2026-11-03T10:00:00Z");
    private static final Instant T2 = Instant.parse("2026-11-04T10:00:00Z");
    private static final Instant T3 = Instant.parse("2026-11-05T10:00:00Z");

    @Autowired private ListingIngestionService service;
    @Autowired private VehicleCatalogService catalog;
    @Autowired private VehicleModelRepository vehicleModels;
    @Autowired private PrivateListingRepository privateListings;
    @Autowired private PrivateTargetRepository targets;
    @Autowired private DealerListingRepository dealerListings;
    @Autowired private ListingPriceHistoryRepository priceHistory;

    @BeforeEach
    void catalogAndTargets() {
        vehicleModels.insertIfAbsent("VOLKSWAGEN", "POLO");
        vehicleModels.insertIfAbsent("CHEVROLET", "ONIX");
        vehicleModels.insertIfAbsent("CHEVROLET", "ONIX PLUS");
        ReflectionTestUtils.invokeMethod(catalog, "loadCatalog");

        targets.save(new PrivateTarget(new PrivateTargetId("SP", "VOLKSWAGEN POLO", 2025), 1, T1));
        targets.save(new PrivateTarget(new PrivateTargetId("SP", "CHEVROLET ONIX", 2025), 2, T1));
        targets.flush();
    }

    @Test
    @DisplayName("observed de alvo: grava em private_listings e NUNCA em listings, histórico ou catálogo")
    void observed_target_neverTouchesGiroTables() throws IOException {
        long models = vehicleModels.count();

        service.process(observed("1515490293", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2025"));

        PrivateListing l = privateListings.findForUpdate("1515490293").orElseThrow();
        assertThat(l.getStatus()).isEqualTo(PrivateListingStatus.ACTIVE);
        assertThat(l.getBrand()).isEqualTo("VOLKSWAGEN");
        assertThat(l.getNormalizedModel()).isEqualTo("VOLKSWAGEN POLO");
        assertThat(l.getVehicleYear()).isEqualTo(2025);
        assertThat(l.getPrice()).isEqualByComparingTo("54600");
        assertThat(l.getFirstSeenAt()).isEqualTo(T1);
        assertThat(dealerListings.count()).isZero();
        assertThat(priceHistory.count()).isZero();
        assertThat(vehicleModels.count()).isEqualTo(models);
    }

    @Test
    @DisplayName("observed repetido: atualiza preço e last_seen_at, mantém first_seen_at; evento atrasado é ignorado")
    void observed_again_updates() throws IOException {
        service.process(observed("1", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2025"));
        service.process(observed("1", T3, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 52.000", "2025"));
        service.process(observed("1", T2, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 60.000", "2025"));

        PrivateListing l = privateListings.findForUpdate("1").orElseThrow();
        assertThat(l.getPrice()).isEqualByComparingTo("52000");
        assertThat(l.getFirstSeenAt()).isEqualTo(T1);
        assertThat(l.getLastSeenAt()).isEqualTo(T3);
    }

    @Test
    @DisplayName("descarta o que não é alvo: outro ano, modelo fora do catálogo, UF sem alvo; nada é gravado")
    void observed_notTarget_isDiscarded() throws IOException {
        service.process(observed("2", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2024"));
        service.process(observed("3", T1, "Volkswagen", "Fusca 1.3", "R$ 30.000", "2025"));
        service.process(observed("4", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2025")
                .withPayload(fixture().replace("\"uf\": \"SP\"", "\"uf\": \"RJ\"")));

        assertThat(privateListings.count()).isZero();
    }

    @Test
    @DisplayName("modelo mais específico vence: 'Onix Plus' não vira ONIX; 'GM - Chevrolet' casa com CHEVROLET")
    void observed_mostSpecificModelWins() throws IOException {
        service.process(observed("5", T1, "GM - Chevrolet", "Onix Plus 1.0 Turbo", "R$ 70.000", "2025"));
        assertThat(privateListings.count()).isZero(); // ONIX PLUS não é alvo, e não pode virar ONIX

        service.process(observed("6", T1, "GM - Chevrolet", "Onix 1.0 LT", "R$ 70.000", "2025"));
        assertThat(privateListings.findForUpdate("6").orElseThrow().getNormalizedModel()).isEqualTo("CHEVROLET ONIX");
    }

    @Test
    @DisplayName("anúncio profissional vai para a DLQ (IllegalArgumentException) e não é gravado")
    void observed_professional_isInvalid() throws IOException {
        StreamEnvelope e = observed("7", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2025")
                .withPayload(fixture().replace("\"professionalAd\": false", "\"professionalAd\": true"));

        assertThatThrownBy(() -> service.process(e)).isInstanceOf(IllegalArgumentException.class);
        assertThat(privateListings.count()).isZero();
    }

    @Test
    @DisplayName("removed marca REMOVED; alive posterior reativa; evento atrasado não desfaz o estado")
    void removedAndAlive() throws IOException {
        service.process(observed("8", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2025"));

        service.process(event("8", StreamEnvelope.REMOVED, T2));
        assertThat(privateListings.findForUpdate("8").orElseThrow().getStatus()).isEqualTo(PrivateListingStatus.REMOVED);

        service.process(event("8", StreamEnvelope.ALIVE, T3));
        PrivateListing l = privateListings.findForUpdate("8").orElseThrow();
        assertThat(l.getStatus()).isEqualTo(PrivateListingStatus.ACTIVE);
        assertThat(l.getRemovedAt()).isNull();

        service.process(event("8", StreamEnvelope.REMOVED, T2)); // atrasado: foi visto vivo depois
        assertThat(privateListings.findForUpdate("8").orElseThrow().getStatus()).isEqualTo(PrivateListingStatus.ACTIVE);

        service.process(event("999", StreamEnvelope.REMOVED, T3)); // desconhecido: ignorado
    }

    @Test
    @DisplayName("search.completed: apaga só o que não voltou naquele alvo; outros alvos e alvo sem evento ficam")
    void searchCompleted_rotatesOnlyThatTarget() throws IOException {
        service.process(observed("10", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 54.600", "2025"));
        service.process(observed("11", T1, "Volkswagen", "Polo Track 1.0 Flex 12V 5P", "R$ 55.000", "2025"));
        service.process(observed("20", T1, "GM - Chevrolet", "Onix 1.0 LT", "R$ 70.000", "2025"));

        service.process(searchCompleted(T2, "VOLKSWAGEN POLO", 2025, "[\"10\", \"999\"]"));
        assertThat(privateListings.findAll()).extracting(PrivateListing::getExternalId).containsExactlyInAnyOrder("10", "20");

        service.process(searchCompleted(T3, "VOLKSWAGEN POLO", 2025, "[]")); // busca ok sem nenhum particular
        assertThat(privateListings.findAll()).extracting(PrivateListing::getExternalId).containsExactly("20");
    }

    @Test
    @DisplayName("search.completed inválido vai para a DLQ")
    void searchCompleted_invalid() {
        StreamEnvelope e = new StreamEnvelope(1, "olx", StreamEnvelope.SEARCH_COMPLETED, "SP|X|2025", T1, "{\"state\":\"SP\"}");
        assertThatThrownBy(() -> service.process(e)).isInstanceOf(IllegalArgumentException.class);
    }

    // ------------------------------------------------------------------ //

    private static StreamEnvelope observed(String id, Instant at, String brand, String version, String price, String year)
            throws IOException {
        String payload = fixture()
                .replace("\"Volkswagen\"", "\"" + brand + "\"")
                .replace("\"Polo Track 1.0 Flex 12V 5P\"", "\"" + version + "\"")
                .replace("R$ 54.600", price)
                .replace("\"value\": \"2025\"", "\"value\": \"" + year + "\"");
        return new StreamEnvelope(1, "olx", StreamEnvelope.OBSERVED, id, at, payload);
    }

    private static StreamEnvelope event(String id, String type, Instant at) {
        return new StreamEnvelope(1, "olx", type, id, at, null);
    }

    private static StreamEnvelope searchCompleted(Instant at, String model, int year, String listIds) {
        String payload = "{\"state\":\"SP\",\"normalizedModel\":\"" + model + "\",\"vehicleYear\":" + year
                + ",\"listIds\":" + listIds + "}";
        return new StreamEnvelope(1, "olx", StreamEnvelope.SEARCH_COMPLETED, "SP|" + model + "|" + year, at, payload);
    }

    private static String fixture() throws IOException {
        try (var in = PrivateListingServiceIntegrationTest.class.getResourceAsStream("/olx/anuncio_particular_polo.json")) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
