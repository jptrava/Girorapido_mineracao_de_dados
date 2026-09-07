package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

public record RankingItemResponse (
    String brandModel,
    BigDecimal avgDaysOnMarket,
    Integer sampleSize,
    BigDecimal avgPrice,
    BigDecimal variation
) {}
