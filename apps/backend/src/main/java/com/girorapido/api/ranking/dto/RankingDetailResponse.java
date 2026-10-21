package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/** Detalhe de uma linha do ranking (modelo + ano + UF + cidade + período). */
public record RankingDetailResponse(
        String normalizedModel,
        int vehicleYear,
        Metrics metrics,
        PriceRange priceRange,
        long listingsTotal,
        List<ListingSummaryResponse> listings,
        List<YearSummary> otherYears
) {

    /** Todas as colunas da linha do read model. */
    public record Metrics(
            String brand,
            int activeCount,
            int newCount,
            int soldCount,
            BigDecimal avgDaysOnLot,
            BigDecimal medianDaysOnLot,
            BigDecimal medianStockAgeDays,
            BigDecimal avgPriceActive,
            BigDecimal medianPriceActive,
            BigDecimal avgPriceSold,
            BigDecimal medianPriceSold,
            BigDecimal rankingScore,
            Instant updatedAt
    ) {}

    /** Menor e maior preço entre os anúncios ativos da linha; nulos sem anúncio ativo. */
    public record PriceRange(BigDecimal min, BigDecimal max) {}

    /** Outro ano do mesmo modelo na mesma UF/cidade/período (comparativo de anos). */
    public record YearSummary(
            int vehicleYear,
            BigDecimal medianPriceActive,
            BigDecimal medianDaysOnLot,
            int soldCount,
            int activeCount
    ) {}
}
