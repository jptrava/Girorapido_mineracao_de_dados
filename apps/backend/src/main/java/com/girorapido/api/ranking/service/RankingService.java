package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.entity.Listing;
import com.girorapido.api.ranking.entity.ListingStatus;
import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.repository.ListingRepository;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.stream.IntStream;

@Service
public class RankingService {

    private final ModelMarketMetricRepository metricRepository;
    private final ListingRepository listingRepository;

    public RankingService(
            ModelMarketMetricRepository metricRepository,
            ListingRepository listingRepository
    ) {
        this.metricRepository = metricRepository;
        this.listingRepository = listingRepository;
    }

    public RankingResponse getRanking(
            String region,
            PeriodType period,
            int page,
            int size
    ) {
        /*
         * O Worker é responsável pelo cálculo das métricas.
         * A API somente lê model_market_metrics.
         *
         * O período ainda não altera a query porque o schema
         * atual não possui métricas históricas por período.
         */

        Page<ModelMarketMetric> metrics =
                metricRepository
                        .findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                                region,
                                PageRequest.of(page, size)
                        );

        List<RankingItemResponse> content =
                IntStream.range(0, metrics.getContent().size())
                        .mapToObj(index -> {
                            ModelMarketMetric metric =
                                    metrics.getContent().get(index);

                            return new RankingItemResponse(
                                    ((long) page * size) + index + 1,
                                    metric.getId().getNormalizedModel(),
                                    metric.getAverageDaysOnLot(),
                                    metric.getSampleSize(),
                                    metric.getAvgPrice()
                            );
                        })
                        .toList();

        return new RankingResponse(
                content,
                page,
                size,
                metrics.getTotalElements(),
                metrics.getTotalPages()
        );
    }

    public RankingDetailResponse getDetail(
            String region,
            String normalizedModel
    ) {
        List<Listing> listings =
                listingRepository
                        .findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                                normalizedModel,
                                region,
                                ListingStatus.ACTIVE
                        );

        if (listings.isEmpty()) {
            throw new IllegalArgumentException(
                    "No active listings found for the requested model and region"
            );
        }

        BigDecimal avgPrice =
                listings.stream()
                        .map(Listing::getPrice)
                        .reduce(BigDecimal.ZERO, BigDecimal::add)
                        .divide(
                                BigDecimal.valueOf(listings.size()),
                                2,
                                RoundingMode.HALF_UP
                        );

        BigDecimal minPrice =
                listings.stream()
                        .map(Listing::getPrice)
                        .min(BigDecimal::compareTo)
                        .orElse(null);

        BigDecimal maxPrice =
                listings.stream()
                        .map(Listing::getPrice)
                        .max(BigDecimal::compareTo)
                        .orElse(null);

        List<ListingSummaryResponse> listingResponses =
                listings.stream()
                        .map(listing ->
                                new ListingSummaryResponse(
                                        listing.getStore(),
                                        listing.getPrice(),
                                        listing.getMileage(),
                                        listing.getVehicleYear(),
                                        listing.getOriginalUrl()
                                )
                        )
                        .toList();

        /*
         * O tempo médio de giro e a quantidade de anúncios
         * da métrica devem vir do read model do Worker.
         */
        ModelMarketMetric metric =
                metricRepository.findById(
                        new com.girorapido.api.ranking.entity.ModelMarketMetricId(
                                normalizedModel,
                                region
                        )
                ).orElse(null);

        return new RankingDetailResponse(
                normalizedModel,
                metric != null
                        ? metric.getAverageDaysOnLot()
                        : null,
                avgPrice,
                minPrice,
                maxPrice,
                listings.size(),
                listingResponses
        );
    }
}