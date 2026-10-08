package com.girorapido.api.ranking.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.math.BigDecimal;

/**
 * Filtros comuns de {@code GET /ranking} e {@code GET /ranking/overview} (docs/dados.md, seção 4.3),
 * preenchidos a partir dos query params. Só {@code region} é obrigatório.
 */
public record RankingFilters(
        @Schema(description = "UF dos anúncios", example = "SP", requiredMode = Schema.RequiredMode.REQUIRED)
        String region,

        @Schema(description = "Cidade; ausente = UF inteira", example = "Campinas")
        String city,

        @Schema(description = "Janela das métricas (padrão LAST_30_DAYS)", example = "LAST_30_DAYS")
        PeriodType period,

        @Schema(description = "Nível das linhas: year (modelo + ano, padrão) ou model (todos os anos)", example = "year")
        String level,

        @Schema(description = "Busca parcial no modelo", example = "CIVIC")
        String search,

        @Schema(description = "Marca exata", example = "HONDA")
        String brand,

        @Schema(description = "Ano-modelo mínimo (ignorado em level=model)", example = "2018")
        Integer minYear,

        @Schema(description = "Ano-modelo máximo (ignorado em level=model)", example = "2024")
        Integer maxYear,

        @Schema(description = "Mínimo da mediana de dias de pátio", example = "5")
        BigDecimal minDays,

        @Schema(description = "Máximo da mediana de dias de pátio", example = "30")
        BigDecimal maxDays,

        @Schema(description = "Mínimo do preço mediano anunciado (R$)", example = "30000")
        BigDecimal minPrice,

        @Schema(description = "Máximo do preço mediano anunciado (R$)", example = "150000")
        BigDecimal maxPrice,

        @Schema(description = "Mínimo de vendas no período", example = "5")
        Integer minSales
) {
}
