package com.girorapido.api.ranking.repository;

import java.math.BigDecimal;

/** Faixa de preço e total dos anúncios ativos de uma linha do detalhe. */
public record PriceRangeRow(BigDecimal min, BigDecimal max, Long total) {}
