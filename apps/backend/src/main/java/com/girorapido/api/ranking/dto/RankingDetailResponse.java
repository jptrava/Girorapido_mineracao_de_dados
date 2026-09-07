package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;
import java.util.List;

public record RankingDetailResponse(
        String brandModel,
        BigDecimal avgDaysOnMarket,
        BigDecimal avgPrice,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        Integer activeListingsCount,
        List<ListingSummaryResponse> listings
) {
}