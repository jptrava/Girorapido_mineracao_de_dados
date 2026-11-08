package com.girorapido.worker.privatelisting.fipe;

import com.girorapido.worker.privatelisting.fipe.FipeClient.FipeUnavailableException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Casamento OLX → FIPE com nomes reais das duas fontes (consultas de 08/11/2026); sem rede. */
@DisplayName("FipeReferenceService")
class FipeReferenceServiceTest {

    private final Map<String, String> responses = new HashMap<>();
    private final List<String> calls = new ArrayList<>();
    private FipeReferenceService service;

    @BeforeEach
    void setUp() {
        responses.put("/cars/brands", """
                [{"code":"59","name":"VW - VolksWagen"},{"code":"23","name":"GM - Chevrolet"},{"code":"26","name":"Hyundai"}]""");
        responses.put("/cars/brands/59/models", """
                [{"code":"10176","name":"Polo Track 1.0 Flex 12V 5p"},
                 {"code":"11082","name":"Polo Track Rock in Rio 1.0 Flex 12V 5p"},
                 {"code":"10110","name":"Polo Highline TSI 1.0 Flex 12V Aut."},
                 {"code":"10994","name":"Polo Sense TSI 1.0 Flex 12V Aut"},
                 {"code":"7001","name":"Gol 1.0 Flex 12V 5p"},
                 {"code":"7002","name":"Gol 1.0 Flex 12V 4p"}]""");
        responses.put("/cars/brands/23/models", """
                [{"code":"1","name":"ONIX HATCH LT 1.0 12V Flex 5p Mec."},{"code":"2","name":"ONIX HATCH 1.0 12V TB Flex 5p Aut."}]""");
        responses.put("/cars/brands/26/models", """
                [{"code":"5","name":"HB20 Sense 1.0 Flex 12V Mec."}]""");
        responses.put("/cars/brands/59/models/10176/years", """
                [{"code":"2024-5","name":"2024 Flex"},{"code":"2025-5","name":"2025 Flex"},{"code":"2026-5","name":"2026 Flex"},{"code":"32000-5","name":"32000 Flex"}]""");
        responses.put("/cars/brands/59/models/10176/years/2025-5", """
                {"price":"R$ 73.315,00","modelYear":2025,"fuel":"Flex","referenceMonth":"novembro de 2026"}""");
        responses.put("/cars/brands/59/models/10110/years", """
                [{"code":"2025-5","name":"2025 Flex"},{"code":"2025-1","name":"2025 Gasolina"}]""");
        responses.put("/cars/brands/59/models/10110/years/2025-5", """
                {"price":"R$ 101.245,00","modelYear":2025,"fuel":"Flex","referenceMonth":"novembro de 2026"}""");
        responses.put("/cars/brands/26/models/5/years", """
                [{"code":"2021-5","name":"2021 Flex"}]""");
        responses.put("/cars/brands/26/models/5/years/2021-5", """
                {"price":"R$ 58.000,00","modelYear":2021,"fuel":"Flex","referenceMonth":"novembro de 2026"}""");

        service = new FipeReferenceService(new FipeClient(path -> {
            calls.add(path);
            return responses.get(path);
        }));
    }

    @Test
    @DisplayName("Track e Highline do mesmo modelo e ano têm referências diferentes")
    void trackAndHighlineDiffer() {
        assertThat(service.referencePrice("VOLKSWAGEN", "Polo Track 1.0 Flex 12V 5P", 2025, "Flex"))
                .hasValueSatisfying(p -> assertThat(p).isEqualByComparingTo("73315"));
        assertThat(service.referencePrice("VOLKSWAGEN", "Polo Highline TSI 1.0 Flex 12V Aut.", 2025, "Flex"))
                .hasValueSatisfying(p -> assertThat(p).isEqualByComparingTo("101245"));
    }

    @Test
    @DisplayName("casa por termos, sem ordem, acento, portas nem 'flex' (HB20 'MEC' × 'Mec.')")
    void matchesBySetOfTerms() {
        assertThat(service.referencePrice("HYUNDAI", "HB20 Sense 1.0 Flex 12V MEC", 2021, "Flex"))
                .hasValueSatisfying(p -> assertThat(p).isEqualByComparingTo("58000"));
        assertThat(FipeReferenceService.tokens("Onix Hatch LT 1.0 12V Flex Mec. 4P"))
                .isEqualTo(FipeReferenceService.tokens("ONIX HATCH LT 1.0 12V Flex 5p Mec."));
    }

    @Test
    @DisplayName("sem casamento exato não há referência (acabamento que a FIPE não tem): nunca aproxima")
    void noExactMatchMeansNoReference() {
        assertThat(service.referencePrice("VOLKSWAGEN", "Polo Sense 1.0 170 TSI", 2025, "Flex")).isEmpty();
        assertThat(service.referencePrice("GM - Chevrolet", "Onix Hatch Premier 1.0 12V TB Flex Aut. 4P", 2022, "Flex")).isEmpty();
    }

    @Test
    @DisplayName("dois modelos FIPE com os mesmos termos (só muda a porta): ambíguo, sem referência")
    void ambiguousModelMeansNoReference() {
        assertThat(service.referencePrice("VOLKSWAGEN", "Gol 1.0 Flex 12V", 2020, "Flex")).isEmpty();
    }

    @Test
    @DisplayName("ano inexistente na FIPE, marca desconhecida e combustível ambíguo não geram referência")
    void yearBrandAndFuel() {
        assertThat(service.referencePrice("VOLKSWAGEN", "Polo Track 1.0 Flex 12V 5P", 2019, "Flex")).isEmpty();
        assertThat(service.referencePrice("MARCA INEXISTENTE", "Polo Track 1.0 Flex 12V 5P", 2025, "Flex")).isEmpty();
        // Highline 2025 existe em Flex e Gasolina: sem o combustível do anúncio não dá para escolher
        assertThat(service.referencePrice("VOLKSWAGEN", "Polo Highline TSI 1.0 Flex 12V Aut.", 2025, null)).isEmpty();
        assertThat(service.referencePrice("VOLKSWAGEN", "Polo Highline TSI 1.0 Flex 12V Aut.", 2025, "Gasolina")).isEmpty(); // sem preço no fake
    }

    @Test
    @DisplayName("cache: repetir a consulta (achada ou não) não chama a FIPE de novo")
    void cachesFoundAndMissing() {
        service.referencePrice("VOLKSWAGEN", "Polo Track 1.0 Flex 12V 5P", 2025, "Flex");
        service.referencePrice("VOLKSWAGEN", "Polo Sense 1.0 170 TSI", 2025, "Flex");
        int before = calls.size();

        service.referencePrice("VOLKSWAGEN", "Polo Track 1.0 Flex 12V 5P", 2025, "Flex");
        service.referencePrice("VOLKSWAGEN", "Polo Sense 1.0 170 TSI", 2025, "Flex");

        assertThat(calls).hasSize(before);
    }

    @Test
    @DisplayName("FIPE indisponível (429/rede) propaga a exceção: a rodada para e nada é gravado")
    void unavailablePropagates() {
        FipeReferenceService failing = new FipeReferenceService(new FipeClient(path -> {
            throw new FipeUnavailableException("FIPE respondeu HTTP 429", null);
        }));
        assertThatThrownBy(() -> failing.referencePrice("VOLKSWAGEN", "Polo Track 1.0 Flex 12V 5P", 2025, "Flex"))
                .isInstanceOf(FipeUnavailableException.class);
    }
}
