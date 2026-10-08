package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * KPIs e pontos da matriz para os mesmos filtros da tabela (docs/dados.md, seção 4.3).
 * Médias ponderadas: giro pelas vendas, preço pelo estoque. Medianas não são agregáveis entre linhas.
 */
public record RankingOverviewResponse(
        long rowCount,
        long activeCount,
        long newCount,
        long soldCount,
        BigDecimal weightedAvgDaysOnLot,
        BigDecimal weightedAvgPriceActive,
        MatrixPoint top,
        List<MatrixPoint> matrix
) {

    /** Ponto da matriz: só linhas com venda e preço no período (sem ponto inventado). */
    public record MatrixPoint(
            String normalizedModel,
            int vehicleYear,
            BigDecimal medianDaysOnLot,
            BigDecimal medianPriceActive,
            int soldCount
    ) {}
}
