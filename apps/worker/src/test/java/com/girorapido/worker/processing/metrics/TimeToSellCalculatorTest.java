package com.girorapido.worker.processing.metrics;

import com.girorapido.worker.entity.DealerListing;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.*;

/**
 * Testes unitários do {@link TimeToSellCalculator}.
 *
 * <p>Não precisa de Spring Context — cobre apenas lógica pura de cálculo e filtragem.
 * Cada teste é determinístico (sem dependência de Instant.now()).
 */
@DisplayName("TimeToSellCalculator — unitário")
class TimeToSellCalculatorTest {

    private TimeToSellCalculator calculator;

    // Instante base fixo para cenários determinísticos
    private static final Instant BASE = Instant.parse("2026-06-01T10:00:00Z");

    @BeforeEach
    void setUp() {
        calculator = new TimeToSellCalculator();
    }

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    /** Cria um listing vendido com duração controlada de dias de pátio. */
    private DealerListing soldListing(String externalId, int daysOnLot) {
        Instant firstSeen = BASE.minus(30, ChronoUnit.DAYS);
        Instant soldAt = firstSeen.plus(daysOnLot, ChronoUnit.DAYS);

        DealerListing listing = DealerListing.create(
                externalId, "olx", "VW Gol",
                new BigDecimal("35000"), "SP", firstSeen
        );
        listing.markSold(soldAt);
        return listing;
    }

    /** Cria um listing ativo (sem soldAt). */
    private DealerListing activeListing(String externalId) {
        return DealerListing.create(
                externalId, "olx", "VW Gol",
                new BigDecimal("35000"), "SP", BASE.minus(10, ChronoUnit.DAYS)
        );
    }

    /** Cria um listing ghost (dados potencialmente corrompidos). */
    private DealerListing ghostListing(String externalId, int daysOnLot) {
        DealerListing listing = soldListing(externalId, daysOnLot);
        listing.markGhost();
        return listing;
    }

    // ================================================================== //
    //  Cenários de lista vazia / sem amostras válidas                     //
    // ================================================================== //

    @Nested
    @DisplayName("Sem amostras válidas")
    class EmptyResults {

        @Test
        @DisplayName("lista null retorna resultado vazio")
        void nullList_returnsEmpty() {
            TimeToSellResult result = calculator.calculate(null);

            assertThat(result.hasData()).isFalse();
            assertThat(result.sampleSize()).isZero();
            assertThat(result.averageDaysOnLot()).isZero();
            assertThat(result.isLowSample()).isTrue();
        }

        @Test
        @DisplayName("lista vazia retorna resultado vazio")
        void emptyList_returnsEmpty() {
            TimeToSellResult result = calculator.calculate(Collections.emptyList());

            assertThat(result.hasData()).isFalse();
            assertThat(result.sampleSize()).isZero();
            assertThat(result.isLowSample()).isTrue();
        }

        @Test
        @DisplayName("lista com apenas listings ativos (sem vendas) retorna resultado vazio")
        void onlyActiveListings_returnsEmpty() {
            TimeToSellResult result = calculator.calculate(List.of(
                    activeListing("ativo-1"),
                    activeListing("ativo-2")
            ));

            assertThat(result.hasData()).isFalse();
            assertThat(result.sampleSize()).isZero();
        }

        @Test
        @DisplayName("lista com apenas ghosts retorna resultado vazio")
        void onlyGhosts_returnsEmpty() {
            TimeToSellResult result = calculator.calculate(List.of(
                    ghostListing("ghost-1", 10),
                    ghostListing("ghost-2", 20)
            ));

            assertThat(result.hasData()).isFalse();
        }
    }

    // ================================================================== //
    //  Cálculo correto da média                                          //
    // ================================================================== //

    @Nested
    @DisplayName("Cálculo de média")
    class AverageCalculation {

        @Test
        @DisplayName("um único listing vendido calcula média correta")
        void singleSoldListing_correctAverage() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 15)
            ));

            assertThat(result.hasData()).isTrue();
            assertThat(result.averageDaysOnLot()).isEqualTo(15.0);
            assertThat(result.sampleSize()).isEqualTo(1);
        }

        @Test
        @DisplayName("múltiplos listings: média aritmética correta — (10+20+30)/3 = 20.0")
        void multipleListings_correctArithmeticMean() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 10),
                    soldListing("gol-2", 20),
                    soldListing("gol-3", 30)
            ));

            assertThat(result.averageDaysOnLot()).isEqualTo(20.0);
            assertThat(result.sampleSize()).isEqualTo(3);
        }

        @Test
        @DisplayName("venda no mesmo dia (0 dias de pátio) é válida e entra no cálculo")
        void zeroDaySale_isValid() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("flash-1", 0)
            ));

            assertThat(result.hasData()).isTrue();
            assertThat(result.averageDaysOnLot()).isEqualTo(0.0);
            assertThat(result.sampleSize()).isEqualTo(1);
        }

        @Test
        @DisplayName("conversão para BigDecimal arredonda com 2 casas decimais")
        void averageAsBigDecimal_roundsCorrectly() {
            // 7 dias + 10 dias = 17/2 = 8.50
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 7),
                    soldListing("gol-2", 10)
            ));

            assertThat(result.averageDaysOnLotAsBigDecimal())
                    .isEqualByComparingTo("8.50");
        }

        @Test
        @DisplayName("resultado vazio retorna BigDecimal null")
        void emptyResult_bigDecimalIsNull() {
            TimeToSellResult result = calculator.calculate(Collections.emptyList());

            assertThat(result.averageDaysOnLotAsBigDecimal()).isNull();
        }
    }

    // ================================================================== //
    //  Filtragem de dados inválidos                                      //
    // ================================================================== //

    @Nested
    @DisplayName("Filtragem de qualidade de dados")
    class DataQualityFiltering {

        @Test
        @DisplayName("ghosts são filtrados — não entram na média")
        void ghostsAreFiltered() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("valido-1", 10),     // 10 dias ✓
                    ghostListing("ghost-1", 100),     // ghost ✗
                    soldListing("valido-2", 20)       // 20 dias ✓
            ));

            // Média deve ser (10+20)/2 = 15.0, ghost ignorado
            assertThat(result.averageDaysOnLot()).isEqualTo(15.0);
            assertThat(result.sampleSize()).isEqualTo(2);
        }

        @Test
        @DisplayName("listings ativos (sem soldAt) são filtrados")
        void activeListingsAreFiltered() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("vendido-1", 10),
                    activeListing("ativo-1"),          // sem soldAt ✗
                    soldListing("vendido-2", 20)
            ));

            assertThat(result.averageDaysOnLot()).isEqualTo(15.0);
            assertThat(result.sampleSize()).isEqualTo(2);
        }

        @Test
        @DisplayName("duração negativa (soldAt antes de firstSeenAt) é descartada — dados corrompidos")
        void negativeDuration_isDiscarded() {
            // Cria listing com soldAt anterior a firstSeenAt (impossível no mundo real)
            Instant firstSeen = BASE;
            Instant corruptedSoldAt = BASE.minus(5, ChronoUnit.DAYS); // 5 dias ANTES

            DealerListing corrupted = DealerListing.create(
                    "corrupted-1", "olx", "VW Gol",
                    new BigDecimal("35000"), "SP", firstSeen
            );
            corrupted.markSold(corruptedSoldAt);

            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("valido-1", 10),
                    corrupted,                          // duração negativa ✗
                    soldListing("valido-2", 20)
            ));

            assertThat(result.averageDaysOnLot()).isEqualTo(15.0);
            assertThat(result.sampleSize()).isEqualTo(2);
        }
    }

    // ================================================================== //
    //  Flag de amostragem baixa                                          //
    // ================================================================== //

    @Nested
    @DisplayName("Flag isLowSample")
    class LowSampleFlag {

        @Test
        @DisplayName("1 amostra → isLowSample = true")
        void oneSample_isLow() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 10)
            ));

            assertThat(result.isLowSample()).isTrue();
        }

        @Test
        @DisplayName("2 amostras → isLowSample = true (abaixo do threshold 3)")
        void twoSamples_isLow() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 10),
                    soldListing("gol-2", 20)
            ));

            assertThat(result.isLowSample()).isTrue();
            assertThat(result.sampleSize()).isEqualTo(2);
        }

        @Test
        @DisplayName("3 amostras → isLowSample = false (exatamente no threshold)")
        void threeSamples_isNotLow() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 10),
                    soldListing("gol-2", 20),
                    soldListing("gol-3", 30)
            ));

            assertThat(result.isLowSample()).isFalse();
            assertThat(result.sampleSize()).isEqualTo(3);
        }

        @Test
        @DisplayName("5 amostras → isLowSample = false, hasData = true")
        void fiveSamples_isNotLow() {
            TimeToSellResult result = calculator.calculate(List.of(
                    soldListing("gol-1", 5),
                    soldListing("gol-2", 10),
                    soldListing("gol-3", 15),
                    soldListing("gol-4", 20),
                    soldListing("gol-5", 25)
            ));

            assertThat(result.isLowSample()).isFalse();
            assertThat(result.hasData()).isTrue();
            assertThat(result.averageDaysOnLot()).isEqualTo(15.0); // (5+10+15+20+25)/5
        }
    }

    // ================================================================== //
    //  TimeToSellResult.of() — validação de invariantes                  //
    // ================================================================== //

    @Nested
    @DisplayName("TimeToSellResult.of() — validação")
    class ResultFactoryValidation {

        @Test
        @DisplayName("averageDaysOnLot negativo lança IllegalArgumentException")
        void negativeAverage_throws() {
            assertThatThrownBy(() -> TimeToSellResult.of(-1.0, 5))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("averageDaysOnLot must be >= 0");
        }

        @Test
        @DisplayName("sampleSize negativo lança IllegalArgumentException")
        void negativeSampleSize_throws() {
            assertThatThrownBy(() -> TimeToSellResult.of(10.0, -1))
                    .isInstanceOf(IllegalArgumentException.class)
                    .hasMessageContaining("sampleSize must be >= 0");
        }

        @Test
        @DisplayName("sampleSize zero retorna instância empty canônica")
        void zeroSampleSize_returnsEmpty() {
            TimeToSellResult result = TimeToSellResult.of(0.0, 0);

            assertThat(result).isSameAs(TimeToSellResult.empty());
        }
    }
}
