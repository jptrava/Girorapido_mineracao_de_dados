package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

public record RankingItemResponse(
        long position,
        String brandModel,
        BigDecimal avgDaysOnMarket,
        Integer salesVolume,
        BigDecimal avgPrice
) {}