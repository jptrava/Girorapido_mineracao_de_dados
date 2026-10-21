package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingFilters;
import com.girorapido.api.ranking.dto.RankingOverviewResponse;
import com.girorapido.api.ranking.repository.ListingRepository;
import com.girorapido.api.ranking.repository.MetricQuery;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import com.girorapido.api.ranking.repository.OverviewTotals;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Sort;

import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("RankingService — unitário")
class RankingServiceTest {

    @Mock private ModelMarketMetricRepository metricRepository;
    @Mock private ListingRepository listingRepository;
    @InjectMocks private RankingService service;

    private static RankingFilters filters(String region, String city, PeriodType period, String level,
                                          Integer minYear, Integer maxYear) {
        return new RankingFilters(region, city, period, level, " civic_% ", "honda",
                minYear, maxYear, null, null, null, null, null);
    }

    @Test
    @DisplayName("toQuery: padrões (UF normalizada, cidade '' = UF, 30 dias, modelo + ano)")
    void toQuery_defaults() {
        MetricQuery q = RankingService.toQuery(filters(" sp ", "  ", null, null, null, null));

        assertThat(q.state()).isEqualTo("SP");
        assertThat(q.city()).isEmpty();
        assertThat(q.periodDays()).isEqualTo((short) 30);
        assertThat(q.minYear()).isEqualTo(1);
        assertThat(q.maxYear()).isEqualTo(Integer.MAX_VALUE);
        assertThat(q.search()).isEqualTo("civic\\_\\%");
        assertThat(q.brand()).isEqualTo("HONDA");
    }

    @Test
    @DisplayName("toQuery: level=model usa a linha 'todos os anos' e ignora o filtro de ano")
    void toQuery_modelLevel() {
        MetricQuery q = RankingService.toQuery(filters("SP", "Campinas", PeriodType.LAST_7_DAYS, "MODEL", 2018, 2020));

        assertThat(q.minYear()).isZero();
        assertThat(q.maxYear()).isZero();
        assertThat(q.city()).isEqualTo("Campinas");
        assertThat(q.periodDays()).isEqualTo((short) 7);
    }

    @Test
    @DisplayName("toQuery: faixa de ano em level=year nunca inclui a linha 0")
    void toQuery_yearRange() {
        MetricQuery q = RankingService.toQuery(filters("SP", null, null, "year", 0, 2020));

        assertThat(q.minYear()).isEqualTo(1);
        assertThat(q.maxYear()).isEqualTo(2020);
    }

    @Test
    @DisplayName("validação: UF, level, size e sortBy inválidos → IllegalArgumentException (400)")
    void validation() {
        assertThatThrownBy(() -> RankingService.toQuery(filters("São Paulo", null, null, null, null, null)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> RankingService.toQuery(filters("SP", null, null, "versao", null, null)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.getRanking(filters("SP", null, null, null, null, null), null, null, 0, 101))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> RankingService.resolveSort("cor", null))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("ordenação: score DESC por padrão, demais colunas ASC; desempate por modelo e ano")
    void resolveSort() {
        assertThat(RankingService.resolveSort(null, null).getOrderFor("rankingScore").getDirection())
                .isEqualTo(Sort.Direction.DESC);
        Sort days = RankingService.resolveSort("days", null);
        assertThat(days.getOrderFor("medianDaysOnLot").getDirection()).isEqualTo(Sort.Direction.ASC);
        assertThat(days.getOrderFor("medianDaysOnLot").getNullHandling()).isEqualTo(Sort.NullHandling.NULLS_LAST);
        assertThat(days.getOrderFor("id.vehicleYear")).isNotNull();
        assertThat(RankingService.resolveSort("price", "desc").getOrderFor("medianPriceActive").getDirection())
                .isEqualTo(Sort.Direction.DESC);
    }

    @Test
    @DisplayName("overview: médias ponderadas (giro pelas vendas, preço pelo estoque)")
    void overview_weightedAverages() {
        // Linha A: 10 dias × 3 vendas, R$ 40k × 2 ativos; linha B: 20 dias × 1 venda, R$ 70k × 1 ativo
        when(metricRepository.overviewTotals(any())).thenReturn(new OverviewTotals(
                2L, 3L, 4L, 4L, new BigDecimal("50"), new BigDecimal("150000")));
        when(metricRepository.findMatrix(any(), any())).thenReturn(List.of());

        RankingOverviewResponse r = service.getOverview(filters("SP", null, null, null, null, null));

        assertThat(r.weightedAvgDaysOnLot()).isEqualByComparingTo("12.50");    // 50 / 4
        assertThat(r.weightedAvgPriceActive()).isEqualByComparingTo("50000");  // 150000 / 3
        assertThat(r.top()).isNull();
        assertThat(r.rowCount()).isEqualTo(2);
    }

    @Test
    @DisplayName("overview sem linhas: contagens zero e médias nulas (nada inventado)")
    void overview_empty() {
        when(metricRepository.overviewTotals(any())).thenReturn(new OverviewTotals(0L, null, null, null, null, null));
        when(metricRepository.findMatrix(any(), any())).thenReturn(List.of());

        RankingOverviewResponse r = service.getOverview(filters("SP", null, null, null, null, null));

        assertThat(r.soldCount()).isZero();
        assertThat(r.weightedAvgDaysOnLot()).isNull();
        assertThat(r.weightedAvgPriceActive()).isNull();
    }

    @Test
    @DisplayName("detalhe de linha inexistente → NoSuchElementException (404)")
    void detail_notFound() {
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getDetail("SP", "HONDA CIVIC", 2021, null, PeriodType.LAST_30_DAYS))
                .isInstanceOf(NoSuchElementException.class);
    }
}
