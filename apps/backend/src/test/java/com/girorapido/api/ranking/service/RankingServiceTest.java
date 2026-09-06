package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.RankingItemResponse;
import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

/**
 * Testes unitários de {@link RankingService} com Mockito.
 *
 * <p>{@link ModelMarketMetric} e {@link ModelMarketMetricId} têm construtores
 * {@code protected}, por isso as fixtures são criadas via reflexão.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("RankingService – unitário")
class RankingServiceTest {

    @Mock
    ModelMarketMetricRepository repository;

    @InjectMocks
    RankingService rankingService;

    // ------------------------------------------------------------------ //
    //  Helpers de fixture                                                  //
    // ------------------------------------------------------------------ //

    /**
     * Cria um {@link ModelMarketMetric} via reflexão, já que o construtor é protected.
     */
    private static ModelMarketMetric buildMetric(String normalizedModel, String location, BigDecimal avgDays) {
        try {
            // --- ModelMarketMetricId ---
            var idCtor = ModelMarketMetricId.class.getDeclaredConstructor();
            idCtor.setAccessible(true);
            var id = (ModelMarketMetricId) idCtor.newInstance();

            var modelField = ModelMarketMetricId.class.getDeclaredField("normalizedModel");
            modelField.setAccessible(true);
            modelField.set(id, normalizedModel);

            var locationField = ModelMarketMetricId.class.getDeclaredField("location");
            locationField.setAccessible(true);
            locationField.set(id, location);

            // --- ModelMarketMetric ---
            var metricCtor = ModelMarketMetric.class.getDeclaredConstructor();
            metricCtor.setAccessible(true);
            var metric = (ModelMarketMetric) metricCtor.newInstance();

            var idField = ModelMarketMetric.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(metric, id);

            var avgField = ModelMarketMetric.class.getDeclaredField("averageDaysOnLot");
            avgField.setAccessible(true);
            avgField.set(metric, avgDays);

            var activeField = ModelMarketMetric.class.getDeclaredField("activeListingsCount");
            activeField.setAccessible(true);
            activeField.set(metric, 10);

            var sold7Field = ModelMarketMetric.class.getDeclaredField("soldLast7Days");
            sold7Field.setAccessible(true);
            sold7Field.set(metric, 3);

            var sold30Field = ModelMarketMetric.class.getDeclaredField("soldLast30Days");
            sold30Field.setAccessible(true);
            sold30Field.set(metric, 5);

            var scoreField = ModelMarketMetric.class.getDeclaredField("rankingScore");
            scoreField.setAccessible(true);
            scoreField.set(metric, new BigDecimal("3.8000"));

            var updatedAtField = ModelMarketMetric.class.getDeclaredField("updatedAt");
            updatedAtField.setAccessible(true);
            updatedAtField.set(metric, Instant.now());

            return metric;

        } catch (Exception e) {
            throw new RuntimeException("Falha ao criar fixture de ModelMarketMetric via reflexão", e);
        }
    }

    // ------------------------------------------------------------------ //
    //  getRanking()                                                        //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("getRanking(): retorna lista mapeada corretamente a partir do repositório")
    void getRanking_returnsMappedList() {
        ModelMarketMetric metric = buildMetric("Honda Civic", "São Paulo", new BigDecimal("8.50"));

        when(repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("São Paulo"))
                .thenReturn(List.of(metric));

        List<RankingItemResponse> result = rankingService.getRanking("São Paulo");

        assertThat(result).hasSize(1);
        RankingItemResponse item = result.get(0);
        assertThat(item.brandModel()).isEqualTo("Honda Civic");
        assertThat(item.avgDaysOnMarket()).isEqualByComparingTo("8.50");
    }

    @Test
    @DisplayName("getRanking(): campos futuros (sampleSize, avgPrice, variation) são null")
    void getRanking_futureFieldsAreNull() {
        ModelMarketMetric metric = buildMetric("Honda Civic", "São Paulo", new BigDecimal("8.50"));

        when(repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("São Paulo"))
                .thenReturn(List.of(metric));

        RankingItemResponse item = rankingService.getRanking("São Paulo").get(0);

        assertThat(item.sampleSize()).isNull();
        assertThat(item.avgPrice()).isNull();
        assertThat(item.variation()).isNull();
    }

    @Test
    @DisplayName("getRanking(): retorna lista vazia quando repositório não encontra resultados")
    void getRanking_returnsEmptyList_whenNoResults() {
        when(repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("Amazonas"))
                .thenReturn(Collections.emptyList());

        List<RankingItemResponse> result = rankingService.getRanking("Amazonas");

        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("getRanking(): preserva a ordem retornada pelo repositório (já ordenada por avgDays ASC)")
    void getRanking_preservesRepositoryOrder() {
        ModelMarketMetric fast  = buildMetric("VW Gol",      "SP", new BigDecimal("5.00"));
        ModelMarketMetric slow  = buildMetric("Toyota Hilux","SP", new BigDecimal("30.00"));

        when(repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("SP"))
                .thenReturn(List.of(fast, slow)); // repositório já ordena

        List<RankingItemResponse> result = rankingService.getRanking("SP");

        assertThat(result).extracting(RankingItemResponse::brandModel)
                .containsExactly("VW Gol", "Toyota Hilux");
    }

    @Test
    @DisplayName("getRanking(): mapeia todos os modelos presentes na lista")
    void getRanking_mapsAllModels() {
        List<ModelMarketMetric> metrics = List.of(
                buildMetric("Fiat Uno",    "RJ", new BigDecimal("3.00")),
                buildMetric("Honda Fit",   "RJ", new BigDecimal("7.00")),
                buildMetric("Chevrolet Onix", "RJ", new BigDecimal("12.00"))
        );

        when(repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("RJ"))
                .thenReturn(metrics);

        List<RankingItemResponse> result = rankingService.getRanking("RJ");

        assertThat(result).hasSize(3);
        assertThat(result).extracting(RankingItemResponse::brandModel)
                .containsExactlyInAnyOrder("Fiat Uno", "Honda Fit", "Chevrolet Onix");
    }

    @Test
    @DisplayName("getRanking(): repassa o parâmetro region corretamente ao repositório")
    void getRanking_passesRegionToRepository() {
        when(repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("Minas Gerais"))
                .thenReturn(Collections.emptyList());

        rankingService.getRanking("Minas Gerais");

        verify(repository).findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc("Minas Gerais");
        verifyNoMoreInteractions(repository);
    }
}