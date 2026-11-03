package com.girorapido.worker.ingestion.provider;

import com.girorapido.worker.ingestion.CanonicalListing;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.math.BigDecimal;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("WebmotorsAdapter — unitário")
class WebmotorsAdapterTest {

    private final WebmotorsAdapter adapter = new WebmotorsAdapter();

    /** ScrapedVehicle no formato publicado pelo scraper (apps/scraper/src/types.ts). */
    private static final String PAYLOAD = """
            {
              "externalId": "56123987", "portal": "Webmotors",
              "brand": "JEEP", "model": "COMPASS", "version": "1.3 T270 TURBO FLEX LONGITUDE AT6",
              "price": 152000, "location": "SP", "state": "São Paulo (SP)", "city": " São  Paulo ",
              "seenAt": "2026-10-06T13:00:00.000Z", "publishedAt": "2026-09-20T10:00:00.000Z",
              "yearFabrication": 2022, "yearModel": 2023, "odometer": 25000,
              "fipePercent": 97.5, "sellerType": "PJ", "sellerAdType": "Concessionária", "sellerName": "Dahruj Jeep",
              "bodyType": "SUV", "transmission": "Automática", "color": "Branco", "armored": "N",
              "vehicleAttributes": ["Único dono"], "goodDeal": true, "auction": false,
              "longComment": "Revisado", "url": "https://www.webmotors.com.br/comprar/jeep/compass/1"
            }
            """;

    @Test
    @DisplayName("mapeia o ScrapedVehicle para o formato canônico")
    void mapsPayload() {
        CanonicalListing c = adapter.toCanonical(PAYLOAD, 1);

        assertThat(c.brand()).isEqualTo("JEEP");
        assertThat(c.model()).isEqualTo("COMPASS");
        assertThat(c.rawModel()).isEqualTo("JEEP COMPASS");
        assertThat(c.vehicleYear()).isEqualTo(2023);
        assertThat(c.engine()).isEqualTo("1.3");
        assertThat(c.transmission()).isEqualTo("AUTOMATICO");
        assertThat(c.state()).isEqualTo("SP");
        assertThat(c.city()).isEqualTo("São Paulo");
        assertThat(c.price()).isEqualByComparingTo(new BigDecimal("152000"));
        assertThat(c.mileage()).isEqualTo(25000);
        assertThat(c.store()).isEqualTo("Dahruj Jeep");
        assertThat(c.originalUrl()).isEqualTo("https://www.webmotors.com.br/comprar/jeep/compass/1");
        assertThat(c.publishedAt()).isEqualTo(Instant.parse("2026-09-20T10:00:00Z"));
    }

    @Test
    @DisplayName("odometer = 0 ou negativo vira null (placeholder de km ausente)")
    void odometerZeroOrNegative_isNull() {
        String payloadZero = PAYLOAD.replace("\"odometer\": 25000", "\"odometer\": 0");
        String payloadNeg = PAYLOAD.replace("\"odometer\": 25000", "\"odometer\": -50");

        assertThat(adapter.toCanonical(payloadZero, 1).mileage()).isNull();
        assertThat(adapter.toCanonical(payloadNeg, 1).mileage()).isNull();
    }

    @Test
    @DisplayName("transmission: vocabulário fechado (AUTOMATICO/MANUAL); não-reconhecido vai para attributes.transmissionRaw")
    void transmission_vocabularyAndFallback() {
        String payloadManual = PAYLOAD.replace("\"transmission\": \"Automática\"", "\"transmission\": \"Manual\"");
        assertThat(adapter.toCanonical(payloadManual, 1).transmission()).isEqualTo("MANUAL");

        String payloadCvt = PAYLOAD.replace("\"transmission\": \"Automática\"", "\"transmission\": \"CVT\"");
        assertThat(adapter.toCanonical(payloadCvt, 1).transmission()).isEqualTo("AUTOMATICO");

        String payloadExotic = PAYLOAD.replace("\"transmission\": \"Automática\"", "\"transmission\": \"Sequencial\"");
        CanonicalListing exotic = adapter.toCanonical(payloadExotic, 1);
        assertThat(exotic.transmission()).isNull();
        assertThat(exotic.attributes()).containsEntry("transmissionRaw", "Sequencial");
    }

    @Test
    @DisplayName("yearModel fora da faixa [1950, anoAtual + 1] vira null")
    void invalidYearModel_isNull() {
        String payloadAntigo = PAYLOAD.replace("\"yearModel\": 2023", "\"yearModel\": 1940");
        String payloadFuturo = PAYLOAD.replace("\"yearModel\": 2023", "\"yearModel\": 2099");

        assertThat(adapter.toCanonical(payloadAntigo, 1).vehicleYear()).isNull();
        assertThat(adapter.toCanonical(payloadFuturo, 1).vehicleYear()).isNull();
    }

    @Test
    @DisplayName("publishedAt no futuro ou anterior a 2000 vira null")
    void publishedAtOutOfRange_isNull() {
        // Visto em 2026-10-06, publicado em 2026-10-10 (> seenAt + 1d)
        String payloadFuturo = PAYLOAD.replace("2026-09-20T10:00:00.000Z", "2026-10-10T10:00:00.000Z");
        assertThat(adapter.toCanonical(payloadFuturo, 1).publishedAt()).isNull();

        // Publicado antes do ano 2000
        String payloadAntigo = PAYLOAD.replace("2026-09-20T10:00:00.000Z", "1999-12-31T23:59:59.000Z");
        assertThat(adapter.toCanonical(payloadAntigo, 1).publishedAt()).isNull();
    }

    @Test
    @DisplayName("campos que não viram coluna vão para attributes")
    void unmappedFields_goToAttributes() {
        CanonicalListing c = adapter.toCanonical(PAYLOAD, 1);

        assertThat(c.attributes())
                .containsEntry("fipePercent", 97.5)
                .containsEntry("bodyType", "SUV")
                .containsEntry("yearFabrication", 2022)
                .containsKeys("color", "goodDeal", "vehicleAttributes", "state")
                .doesNotContainKeys("price", "brand", "version", "location", "publishedAt");
    }

    @Test
    @DisplayName("UF inválida em location: extrai de state (\"Rio de Janeiro (RJ)\")")
    void invalidLocation_fallsBackToState() {
        String payload = PAYLOAD.replace("\"location\": \"SP\"", "\"location\": \"RI\"")
                .replace("São Paulo (SP)", "Rio de Janeiro (RJ)");

        assertThat(adapter.toCanonical(payload, 1).state()).isEqualTo("RJ");
    }

    @Test
    @DisplayName("sem UF válida: rejeita (DLQ)")
    void noValidState_rejects() {
        String payload = PAYLOAD.replace("\"location\": \"SP\"", "\"location\": \"RI\"")
                .replace("São Paulo (SP)", "Rio de Janeiro");

        assertThatThrownBy(() -> adapter.toCanonical(payload, 1))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("UF inválida");
    }

    @Test
    @DisplayName("preço zero: rejeita (DLQ)")
    void zeroPrice_rejects() {
        assertThatThrownBy(() -> adapter.toCanonical(PAYLOAD.replace("\"price\": 152000", "\"price\": 0"), 1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("sem marca e sem modelo: rejeita (DLQ)")
    void noBrandNorModel_rejects() {
        String payload = PAYLOAD.replace("\"brand\": \"JEEP\"", "\"brand\": \"\"")
                .replace("\"model\": \"COMPASS\"", "\"model\": null");

        assertThatThrownBy(() -> adapter.toCanonical(payload, 1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("payload do enricher (só publishedAt, sem preço): vira backfill; sem data ou com preço: rejeita")
    void enricherPayload_isBackfillOnly() {
        String enricher = "{\"externalId\":\"1\",\"portal\":\"Webmotors\",\"publishedAt\":\"2026-09-20T10:00:00.000Z\"}";

        CanonicalListing c = adapter.toCanonical(enricher, 1);
        assertThat(c.isBackfillOnly()).isTrue();
        assertThat(c.publishedAt()).isEqualTo(Instant.parse("2026-09-20T10:00:00Z"));

        assertThatThrownBy(() -> adapter.toCanonical("{\"externalId\":\"1\"}", 1))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> adapter.toCanonical(enricher.replace("}", ",\"price\":9000}"), 1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("JSON inválido ou schemaVersion desconhecido: rejeita (DLQ)")
    void invalidJsonOrVersion_rejects() {
        assertThatThrownBy(() -> adapter.toCanonical("{nao-json", 1)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> adapter.toCanonical(PAYLOAD, 2)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("publishedAt com formato inválido vira null (não rejeita o anúncio)")
    void invalidPublishedAt_isNull() {
        String payload = PAYLOAD.replace("2026-09-20T10:00:00.000Z", "ontem");

        assertThat(adapter.toCanonical(payload, 1).publishedAt()).isNull();
    }

    @ParameterizedTest
    @CsvSource(value = {
            "1.3 T270 TURBO FLEX S AT6|1.3",
            "2.4 16V MULTIAIR FLEX VOLCANO AT9|2.4",
            "1,6 16V FLEXSTART SENSE|1.6",
            "ELÉTRICO GS|ELETRICO",
            "GT LINE|"
    }, delimiter = '|')
    @DisplayName("extractEngine: cilindrada do início da versão ou ELETRICO; desconhecido → null")
    void extractEngine(String version, String expected) {
        assertThat(WebmotorsAdapter.extractEngine(version)).isEqualTo(expected);
    }
}
