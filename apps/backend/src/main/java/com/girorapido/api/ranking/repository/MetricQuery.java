package com.girorapido.api.ranking.repository;

import java.math.BigDecimal;

/**
 * Filtros já resolvidos para {@link ModelMarketMetricRepository#FILTER}.
 *
 * @param city      cidade, ou {@code ""} para a linha da UF inteira
 * @param minYear   faixa de {@code vehicle_year}; {@code 0..0} = nível modelo (todos os anos)
 * @param search    busca parcial, com {@code % _ \} já escapados; null = sem filtro
 */
public record MetricQuery(
        String state,
        String city,
        short periodDays,
        int minYear,
        int maxYear,
        String search,
        String brand,
        BigDecimal minDays,
        BigDecimal maxDays,
        BigDecimal minPrice,
        BigDecimal maxPrice,
        Integer minSales
) {}
