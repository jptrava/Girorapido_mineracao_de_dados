package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

/** Alvo do top 30 da semana. {@code medianDaysOnLot} e {@code bestMargin} podem ser nulos. {@code noReference} = tem anúncios, mas nenhum com preço FIPE de referência. */
public record OpportunityModelResponse(
        String normalizedModel,
        Integer vehicleYear,
        Integer rank,
        BigDecimal medianDaysOnLot,
        long opportunityCount,
        BigDecimal bestMargin,
        boolean noReference
) {}
