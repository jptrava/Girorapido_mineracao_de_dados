package com.girorapido.worker.ingestion.provider;

import com.girorapido.worker.ingestion.CanonicalListing;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("OlxAdapter")
class OlxAdapterTest {

    private final OlxAdapter adapter = new OlxAdapter();

    @Test
    @DisplayName("traduz o anúncio de particular; extras viram attributes e nada pessoal passa")
    void translatesPrivateListing() throws IOException {
        CanonicalListing c = adapter.toCanonical(fixture(), 1);

        assertThat(adapter.provider()).isEqualTo("olx");
        assertThat(c.brand()).isEqualTo("Volkswagen");
        assertThat(c.model()).isNull();
        assertThat(c.rawModel()).isEqualTo("Polo Track 1.0 Flex 12V 5P");
        assertThat(c.version()).isEqualTo("Polo Track 1.0 Flex 12V 5P");
        assertThat(c.vehicleYear()).isEqualTo(2025);
        assertThat(c.engine()).isEqualTo("1.0");
        assertThat(c.transmission()).isEqualTo("MANUAL");
        assertThat(c.state()).isEqualTo("SP");
        assertThat(c.city()).isEqualTo("Itapevi");
        assertThat(c.price()).isEqualByComparingTo("54600");
        assertThat(c.mileage()).isEqualTo(51000);
        assertThat(c.publishedAt()).isEqualTo(Instant.ofEpochSecond(1761920400L));
        assertThat(c.attributes())
                .containsEntry("neighborhood", "Jardim Paulista")
                .containsEntry("oldPrice", new BigDecimal("57500"))
                .containsEntry("imageUrl", "https://img.olx.com.br/images/17/171606326510059.webp")
                .containsEntry("hasAuction", false)
                .containsEntry("isSettled", true)
                .containsEntry("fuel", "Flex")
                .containsEntry("ddd", "11")
                .doesNotContainKeys("user", "name", "phone");
        assertThat(c.attributes().toString()).doesNotContain("Fulano").doesNotContain("11999990000");
    }

    @Test
    @DisplayName("sem has_auction/is_settled no anúncio, a chave não é gravada")
    void absentFlagsAreNotWritten() throws IOException {
        String json = fixture()
                .replace("\"has_auction\"", "\"x_has_auction\"")
                .replace("\"is_settled\"", "\"x_is_settled\"");

        assertThat(adapter.toCanonical(json, 1).attributes()).doesNotContainKeys("hasAuction", "isSettled");
    }

    @Test
    @DisplayName("sem motorpower, o motor sai do início da versão; km 0 vira null")
    void engineFallbackAndZeroMileage() throws IOException {
        String json = fixture()
                .replace("\"motorpower\"", "\"x_motorpower\"")
                .replace("\"51000\"", "\"0\"");

        CanonicalListing c = adapter.toCanonical(json, 1);
        assertThat(c.engine()).isEqualTo("1.0");
        assertThat(c.mileage()).isNull();
    }

    @Test
    @DisplayName("anúncio profissional, sem preço, UF inválida ou ano ausente são rejeitados (DLQ)")
    void rejectsInvalid() throws IOException {
        String base = fixture();

        assertThatThrownBy(() -> adapter.toCanonical(base.replace("\"professionalAd\": false", "\"professionalAd\": true"), 1))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("profissional");
        assertThatThrownBy(() -> adapter.toCanonical(base.replace("R$ 54.600", ""), 1))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Preço");
        assertThatThrownBy(() -> adapter.toCanonical(base.replace("\"uf\": \"SP\"", "\"uf\": \"\""), 1))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("UF");
        assertThatThrownBy(() -> adapter.toCanonical(base.replace("\"2025\"", "\"\""), 1))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Ano");
        assertThatThrownBy(() -> adapter.toCanonical(base, 2))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("schemaVersion");
        assertThatThrownBy(() -> adapter.toCanonical("{não é json", 1))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("anúncios reais da OLX (busca Polo 2025 e Onix 2022 em SP): todos traduzem, com bairro, preço e ano")
    void translatesRealSearchResults() throws IOException {
        int total = 0;
        for (String file : new String[]{"/olx/busca_polo2025_sp.json", "/olx/busca_onix2022_sp.json"}) {
            try (var in = OlxAdapterTest.class.getResourceAsStream(file)) {
                JsonNode ads = new ObjectMapper().readTree(in).get("ads");
                for (JsonNode ad : ads) {
                    CanonicalListing c = adapter.toCanonical(ad.toString(), 1);
                    assertThat(c.brand()).isNotBlank();
                    assertThat(c.version()).isNotBlank();
                    assertThat(c.model()).isNull();
                    assertThat(c.price().signum()).isPositive();
                    assertThat(c.vehicleYear()).isBetween(2021, 2026);
                    assertThat(c.state()).isEqualTo("SP");
                    assertThat(c.city()).isNotBlank();
                    assertThat(c.originalUrl()).startsWith("https://");
                    assertThat(c.publishedAt()).isNotNull();
                    assertThat(c.attributes()).containsKeys("neighborhood", "imageUrl");
                    // quando o anúncio traz o selo, vira booleano; sem a propriedade, a chave não existe
                    for (String flag : new String[]{"hasAuction", "isSettled"}) {
                        if (c.attributes().containsKey(flag)) {
                            assertThat(c.attributes().get(flag)).isInstanceOf(Boolean.class);
                        }
                    }
                    assertThat(c.attributes().toString()).doesNotContainIgnoringCase("phone");
                    total++;
                }
            }
        }
        assertThat(total).isEqualTo(17);
    }

    private static String fixture() throws IOException {
        try (var in = OlxAdapterTest.class.getResourceAsStream("/olx/anuncio_particular_polo.json")) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
