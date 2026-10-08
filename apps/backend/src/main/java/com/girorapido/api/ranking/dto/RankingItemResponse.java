package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;

/**
 * Linha da tabela do ranking. {@code vehicleYear = 0} = todos os anos do modelo (level=model).
 * Métricas nulas = sem dado no período (ex.: giro sem venda); nunca são inventadas.
 */
public record RankingItemResponse(
        long position,
        String normalizedModel,
        String brand,
        int vehicleYear,
        BigDecimal medianDaysOnLot,
        BigDecimal medianPriceActive,
        int soldCount,
        int newCount,
        int activeCount,
        BigDecimal medianStockAgeDays,
        BigDecimal rankingScore
) {}
