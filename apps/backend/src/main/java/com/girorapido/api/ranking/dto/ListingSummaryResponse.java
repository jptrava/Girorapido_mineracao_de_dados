package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

/** Anúncio ativo concorrente exibido no detalhe. {@code daysOnLot} = idade do anúncio. */
public record ListingSummaryResponse(
        String store,
        BigDecimal price,
        Integer mileage,
        Integer vehicleYear,
        String version,
        String engine,
        String transmission,
        String city,
        BigDecimal daysOnLot,
        String originalUrl
) {
}
