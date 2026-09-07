package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.RankingItemResponse;
import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class RankingService {

    private final ModelMarketMetricRepository repository;

    public RankingService(ModelMarketMetricRepository repository) {
        this.repository = repository;
    }

    public List<RankingItemResponse> getRanking(String region, PeriodType period) {
        // TODO: O schema atual não possui suporte a períodos.
        // Por enquanto, todos os períodos utilizam os dados agregados atualmente disponíveis em model_market_metrics.
        // Quando model_period_stats estiver disponível, o período será utilizado na consulta.
        return repository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(region)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    private RankingItemResponse toResponse(ModelMarketMetric metric) {
        return new RankingItemResponse(metric.getId().getNormalizedModel(), metric.getAverageDaysOnLot(), null, null,null);
    }
}