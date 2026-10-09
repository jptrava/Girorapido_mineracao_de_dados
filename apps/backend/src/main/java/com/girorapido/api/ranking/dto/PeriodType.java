package com.girorapido.api.ranking.dto;

/** Janela móvel das métricas de giro, calculadas pelo Worker a partir de {@code sold_at}. */
public enum PeriodType {
    LAST_30_DAYS,
    LAST_7_DAYS
}
