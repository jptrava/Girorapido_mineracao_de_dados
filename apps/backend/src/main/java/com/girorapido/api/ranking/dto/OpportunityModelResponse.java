package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

/** Alvo do top 30 da semana. {@code medianDaysOnLot} e {@code bestMargin} podem ser nulos. {@code lowReference} = sem oportunidade só por ter poucas vendas de referência. */
public record OpportunityModelResponse(
        String normalizedModel,
        Integer vehicleYear,
        Integer rank,
        BigDecimal medianDaysOnLot,
        long opportunityCount,
        BigDecimal bestMargin,
        boolean lowReference
) {}
