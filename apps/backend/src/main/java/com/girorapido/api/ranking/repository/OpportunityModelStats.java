package com.girorapido.api.ranking.repository;

import java.math.BigDecimal;

/** Oportunidades de um modelo + ano: quantidade e maior margem em R$. */
public record OpportunityModelStats(String normalizedModel, Integer vehicleYear, Long opportunityCount, BigDecimal bestMargin) {
}
