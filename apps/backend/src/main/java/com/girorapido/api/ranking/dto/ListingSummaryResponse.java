package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

public record ListingSummaryResponse(
        String store,
        BigDecimal price,
        Integer mileage,
        Integer vehicleYear,
        String originalUrl,
        String version,
        String transmission
) {
}