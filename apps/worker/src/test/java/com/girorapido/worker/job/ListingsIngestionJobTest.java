package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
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
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Testes unitários de {@link ListingsIngestionJob}.
 *
 * <p>Usa Mockito para simular o {@link DealerListingRepository},
 * sem necessidade de banco real.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("ListingsIngestionJob – unitário")
class ListingsIngestionJobTest {

    @Mock
    private DealerListingRepository dealerListingRepository;

    @InjectMocks
    private ListingsIngestionJob job;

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
    @DisplayName("process(): nova listagem deve invocar findByPortalAndExternalId com os dados corretos")
    void process_newListing_queryWithCorrectKey() {
        when(dealerListingRepository.findByPortalAndExternalId("webmotors", "ext-777"))
                .thenReturn(Optional.empty());

        job.process(record("ext-777", "webmotors", "Honda Civic", "95000.00", "RJ"));

        verify(dealerListingRepository).findByPortalAndExternalId("webmotors", "ext-777");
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
