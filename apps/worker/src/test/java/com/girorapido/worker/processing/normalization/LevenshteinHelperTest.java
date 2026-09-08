package com.girorapido.worker.processing.normalization;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("LevenshteinHelper — unitário")
class LevenshteinHelperTest {

    // ------------------------------------------------------------------ //
    //  distance()                                                          //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("distance(): strings idênticas retornam 0")
    void distance_identicalStrings_returnsZero() {
        assertThat(LevenshteinHelper.distance("volkswagen gol", "volkswagen gol")).isZero();
    }

    @Test
    @DisplayName("distance(): string vazia vs não-vazia retorna o comprimento da segunda")
    void distance_emptyVsNonEmpty_returnsLength() {
        assertThat(LevenshteinHelper.distance("", "gol")).isEqualTo(3);
        assertThat(LevenshteinHelper.distance("gol", "")).isEqualTo(3);
    }

    @Test
    @DisplayName("distance(): duas strings vazias retornam 0")
    void distance_bothEmpty_returnsZero() {
        assertThat(LevenshteinHelper.distance("", "")).isZero();
    }

    @ParameterizedTest(name = "distance({0}, {1}) == {2}")
    @DisplayName("distance(): casos conhecidos com resultado esperado")
    @CsvSource({
            "kitten,  sitting,    3",
            "saturday, sunday,    3",
            "onix,    onix,       0",
            "gol,     got,        1",
            "argo,    argi,       1"
    })
    void distance_knownCases(String a, String b, int expected) {
        assertThat(LevenshteinHelper.distance(a.trim(), b.trim())).isEqualTo(expected);
    }

    @Test
    @DisplayName("distance(): lança IllegalArgumentException para null")
    void distance_nullInput_throwsIllegalArgument() {
        assertThatThrownBy(() -> LevenshteinHelper.distance(null, "gol"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> LevenshteinHelper.distance("gol", null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    // ------------------------------------------------------------------ //
    //  similarity()                                                        //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("similarity(): strings idênticas retornam 1.0")
    void similarity_identicalStrings_returnsOne() {
        assertThat(LevenshteinHelper.similarity("onix", "onix")).isEqualTo(1.0);
    }

    @Test
    @DisplayName("similarity(): strings completamente diferentes retornam valor baixo")
    void similarity_completelyDifferent_returnsLowScore() {
        // "abc" vs "xyz" → distance 3, max 3 → similarity 0.0
        assertThat(LevenshteinHelper.similarity("abc", "xyz")).isEqualTo(0.0);
    }

    @Test
    @DisplayName("similarity(): resultado está sempre no intervalo [0.0, 1.0]")
    void similarity_alwaysBounded() {
        double score = LevenshteinHelper.similarity("volkswagen gol", "chevrolet onix");
        assertThat(score).isBetween(0.0, 1.0);
    }

    @Test
    @DisplayName("similarity(): ambas vazias retornam 1.0")
    void similarity_bothEmpty_returnsOne() {
        assertThat(LevenshteinHelper.similarity("", "")).isEqualTo(1.0);
    }
}
