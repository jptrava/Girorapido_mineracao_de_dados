package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.processing.normalization.VehicleNormalizer;
import com.girorapido.worker.repository.DealerListingRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.RecordId;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Testes unitários de {@link ListingsIngestionJob}.
 *
 * <p>Usa Mockito para simular o {@link DealerListingRepository} e o
 * {@link VehicleNormalizer}, sem necessidade de banco real ou catálogo de modelos.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ListingsIngestionJob – unitário")
class ListingsIngestionJobTest {

    @Mock
    private DealerListingRepository dealerListingRepository;

    @Mock
    private VehicleNormalizer vehicleNormalizer;

    @InjectMocks
    private ListingsIngestionJob job;

    // ------------------------------------------------------------------ //
    //  Setup                                                               //
    // ------------------------------------------------------------------ //

    @BeforeEach
    void setUp() {
        // Normalizer como passthrough por padrão — testes de normalização estão em VehicleNormalizerTest
        lenient().when(vehicleNormalizer.normalize(anyString()))
                .thenAnswer(invocation -> invocation.getArgument(0));
    }

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    private static final Instant SEEN_AT = Instant.parse("2026-06-01T12:00:00Z");

    private MapRecord<String, String, String> record(String externalId, String portal,
                                                     String model, String price, String location) {
        return MapRecord.create("listings-stream", Map.of(
                "externalId", externalId,
                "portal",     portal,
                "model",      model,
                "price",      price,
                "location",   location,
                "seenAt",     SEEN_AT.toString()
        )).withId(RecordId.of("1-0"));
    }

    /** Record com campos opcionais preenchidos. */
    private MapRecord<String, String, String> recordWithOptionals(String externalId, String portal,
                                                                   String model, String price,
                                                                   String location, String store,
                                                                   String mileage, String vehicleYear,
                                                                   String originalUrl) {
        Map<String, String> fields = new HashMap<>();
        fields.put("externalId", externalId);
        fields.put("portal",     portal);
        fields.put("model",      model);
        fields.put("price",      price);
        fields.put("location",   location);
        fields.put("seenAt",     SEEN_AT.toString());
        if (store != null)       fields.put("store", store);
        if (mileage != null)     fields.put("mileage", mileage);
        if (vehicleYear != null) fields.put("vehicleYear", vehicleYear);
        if (originalUrl != null) fields.put("originalUrl", originalUrl);

        return MapRecord.create("listings-stream", fields).withId(RecordId.of("1-0"));
    }

    /** Record com publishedAt preenchido (ou não). */
    private MapRecord<String, String, String> recordWithPublishedAt(String publishedAt) {
        Map<String, String> fields = new HashMap<>();
        fields.put("externalId", "ext-pub");
        fields.put("portal",     "webmotors");
        fields.put("model",      "Honda Civic");
        fields.put("price",      "95000.00");
        fields.put("location",   "RJ");
        fields.put("seenAt",     SEEN_AT.toString());
        if (publishedAt != null) fields.put("publishedAt", publishedAt);

        return MapRecord.create("listings-stream", fields).withId(RecordId.of("1-0"));
    }

    /** Record com brand preenchida (ou não). */
    private MapRecord<String, String, String> recordWithBrand(String model, String brand) {
        Map<String, String> fields = new HashMap<>();
        fields.put("externalId", "ext-brand");
        fields.put("portal",     "webmotors");
        fields.put("model",      model);
        fields.put("price",      "95000.00");
        fields.put("location",   "RJ");
        fields.put("seenAt",     SEEN_AT.toString());
        if (brand != null) fields.put("brand", brand);

        return MapRecord.create("listings-stream", fields).withId(RecordId.of("1-0"));
    }

    // ------------------------------------------------------------------ //
    //  process() – listagem NOVA                                           //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("process(): nova listagem deve ser criada e salva")
    void process_newListing_createAndSave() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        job.process(record("ext-001", "olx", "VW Gol 1.0", "35000.00", "SP"));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());

        DealerListing saved = captor.getValue();
        assertThat(saved.getExternalId()).isEqualTo("ext-001");
        assertThat(saved.getPortal()).isEqualTo("olx");
        assertThat(saved.getNormalizedModel()).isEqualTo("VW Gol 1.0");
        assertThat(saved.getPrice()).isEqualByComparingTo("35000.00");
        assertThat(saved.getLocation()).isEqualTo("SP");
        assertThat(saved.getStatus()).isEqualTo(ListingStatus.ACTIVE);
    }

    @Test
    @DisplayName("process(): normalizer é chamado com o modelo bruto do payload")
    void process_newListing_callsNormalizer() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());
        when(vehicleNormalizer.normalize("vw gol 1.0 flex 2020"))
                .thenReturn("VOLKSWAGEN GOL");

        job.process(record("ext-001", "olx", "vw gol 1.0 flex 2020", "35000.00", "SP"));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());
        verify(vehicleNormalizer).normalize("vw gol 1.0 flex 2020");

        assertThat(captor.getValue().getNormalizedModel()).isEqualTo("VOLKSWAGEN GOL");
    }

    @Test
    @DisplayName("process(): nova listagem deve invocar findByPortalAndExternalId com os dados corretos")
    void process_newListing_queryWithCorrectKey() {
        when(dealerListingRepository.findByPortalAndExternalId("webmotors", "ext-777"))
                .thenReturn(Optional.empty());

        job.process(record("ext-777", "webmotors", "Honda Civic", "95000.00", "RJ"));

        verify(dealerListingRepository).findByPortalAndExternalId("webmotors", "ext-777");
    }

    @Test
    @DisplayName("process(): nova listagem com campos opcionais preenchidos")
    void process_newListing_withOptionalFields() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        job.process(recordWithOptionals(
                "ext-opt", "webmotors", "Honda Civic", "95000.00", "RJ",
                "Loja Premium", "45000", "2023", "https://webmotors.com.br/civic-123"));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());

        DealerListing saved = captor.getValue();
        assertThat(saved.getStore()).isEqualTo("Loja Premium");
        assertThat(saved.getMileage()).isEqualTo(45000);
        assertThat(saved.getVehicleYear()).isEqualTo(2023);
        assertThat(saved.getOriginalUrl()).isEqualTo("https://webmotors.com.br/civic-123");
    }

    @Test
    @DisplayName("process(): nova listagem sem campos opcionais grava null")
    void process_newListing_withoutOptionalFields() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        job.process(record("ext-002", "olx", "Gol", "30000.00", "MG"));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());

        DealerListing saved = captor.getValue();
        assertThat(saved.getStore()).isNull();
        assertThat(saved.getMileage()).isNull();
        assertThat(saved.getVehicleYear()).isNull();
        assertThat(saved.getOriginalUrl()).isNull();
    }

    @Test
    @DisplayName("process(): nova listagem com publishedAt usa a data de publicação como firstSeenAt")
    void process_newListing_withPublishedAt_usesItAsFirstSeenAt() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        Instant publishedAt = SEEN_AT.minusSeconds(20 * 86400);
        job.process(recordWithPublishedAt(publishedAt.toString()));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());

        DealerListing saved = captor.getValue();
        assertThat(saved.getFirstSeenAt()).isEqualTo(publishedAt);
        assertThat(saved.getLastSeenAt()).isEqualTo(SEEN_AT);
    }

    @Test
    @DisplayName("process(): nova listagem sem publishedAt usa seenAt como firstSeenAt (fallback)")
    void process_newListing_withoutPublishedAt_fallsBackToSeenAt() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        job.process(recordWithPublishedAt(null));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());

        assertThat(captor.getValue().getFirstSeenAt()).isEqualTo(SEEN_AT);
    }

    @Test
    @DisplayName("process(): com brand, normalizer recebe 'marca modelo' concatenados")
    void process_newListing_withBrand_callsNormalizerWithBrandAndModel() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        job.process(recordWithBrand("KICKS", "NISSAN"));

        verify(vehicleNormalizer).normalize("NISSAN KICKS");
    }

    @Test
    @DisplayName("process(): sem brand, normalizer recebe apenas o modelo (fallback)")
    void process_newListing_withoutBrand_callsNormalizerWithModelOnly() {
        when(dealerListingRepository.findByPortalAndExternalId(anyString(), anyString()))
                .thenReturn(Optional.empty());

        job.process(recordWithBrand("KICKS", null));

        verify(vehicleNormalizer).normalize("KICKS");
    }

    // ------------------------------------------------------------------ //
    //  process() – listagem EXISTENTE                                      //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("process(): listagem existente deve ser atualizada e salva")
    void process_existingListing_updateAndSave() {
        DealerListing existing = DealerListing.create(
                "ext-001", "olx", "VW Gol 1.0",
                new BigDecimal("35000.00"), "SP", SEEN_AT.minusSeconds(3600)
        );

        when(dealerListingRepository.findByPortalAndExternalId("olx", "ext-001"))
                .thenReturn(Optional.of(existing));

        job.process(record("ext-001", "olx", "VW Gol 1.6", "37000.00", "SP"));

        ArgumentCaptor<DealerListing> captor = ArgumentCaptor.forClass(DealerListing.class);
        verify(dealerListingRepository).save(captor.capture());

        DealerListing saved = captor.getValue();
        assertThat(saved.getNormalizedModel()).isEqualTo("VW Gol 1.6");
        assertThat(saved.getPrice()).isEqualByComparingTo("37000.00");
    }

    @Test
    @DisplayName("process(): listagem existente não deve criar uma nova entidade")
    void process_existingListing_doesNotCreateNew() {
        DealerListing existing = DealerListing.create(
                "ext-001", "olx", "VW Gol 1.0",
                new BigDecimal("35000.00"), "SP", SEEN_AT.minusSeconds(3600)
        );

        when(dealerListingRepository.findByPortalAndExternalId("olx", "ext-001"))
                .thenReturn(Optional.of(existing));

        job.process(record("ext-001", "olx", "VW Gol 1.6", "37000.00", "SP"));

        // save é chamado exatamente uma vez com o objeto já existente (não uma nova instância)
        verify(dealerListingRepository, times(1)).save(same(existing));
    }

    // ------------------------------------------------------------------ //
    //  process() – desserialização                                         //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("process(): lança NumberFormatException para preço inválido")
    void process_invalidPrice_throwsNumberFormatException() {
        MapRecord<String, String, String> bad = MapRecord.create("listings-stream", Map.of(
                "externalId", "x",
                "portal",     "olx",
                "model",      "Gol",
                "price",      "INVALID",
                "location",   "SP",
                "seenAt",     SEEN_AT.toString()
        )).withId(RecordId.of("1-0"));

        assertThatThrownBy(() -> job.process(bad))
                .isInstanceOf(NumberFormatException.class);
    }

    @Test
    @DisplayName("process(): lança DateTimeParseException para seenAt inválido")
    void process_invalidSeenAt_throwsDateTimeParseException() {
        MapRecord<String, String, String> bad = MapRecord.create("listings-stream", Map.of(
                "externalId", "x",
                "portal",     "olx",
                "model",      "Gol",
                "price",      "35000",
                "location",   "SP",
                "seenAt",     "not-a-date"
        )).withId(RecordId.of("1-0"));

        assertThatThrownBy(() -> job.process(bad))
                .isInstanceOf(java.time.format.DateTimeParseException.class);
    }
}
