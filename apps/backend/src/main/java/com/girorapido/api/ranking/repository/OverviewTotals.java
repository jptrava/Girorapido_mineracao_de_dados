package com.girorapido.api.ranking.repository;

import java.math.BigDecimal;

/**
 * Somatórios do read model para o overview. Os pesos ({@code daysTimesSold}, {@code priceTimesStock})
 * permitem a média ponderada exata: Σ(média × n) / Σ n. Somas nulas quando não há linha.
 */
public record OverviewTotals(
        Long rowCount,
        Long activeCount,
        Long newCount,
        Long soldCount,
        BigDecimal daysTimesSold,
        BigDecimal priceTimesStock
) {}
