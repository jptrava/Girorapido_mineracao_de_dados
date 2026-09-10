package com.girorapido.worker.job;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Acumulador de métricas de mercado para um par (modelo, localização).
 *
 * <p>Responsável por agregar contadores e valores incrementais durante a varredura
 * de listings no {@link GiroEngineJob}. Cada instância corresponde a um grupo
 * {@code (normalizedModel, location)}.
 *
 * <p><b>Métricas acumuladas:</b>
 * <ul>
 *   <li>Listings ativos e vendidos (7d, 30d)</li>
 *   <li>Dias de pátio (para cálculo de média de tempo de venda)</li>
 *   <li>Preço (para cálculo de preço médio de mercado)</li>
 * </ul>
 *
 * <p>Classe package-private — visível apenas dentro do pacote {@code job}.
 */
class MetricAccumulator {

    // --- Contadores de listings ---
    private int activeListingsCount;
    private int soldLast7Days;
    private int soldLast30Days;

    // --- Acumuladores de dias de pátio ---
    private double totalDaysOnLot;
    private int soldWithDaysOnLot;

    // --- Acumuladores de preço ---
    private BigDecimal totalPrice = BigDecimal.ZERO;
    private int priceCount;

    // ------------------------------------------------------------------ //
    //  Mutadores — chamados pelo GiroEngineJob durante a agregação        //
    // ------------------------------------------------------------------ //

    void incrementActive() {
        activeListingsCount++;
    }

    void incrementSoldLast7Days() {
        soldLast7Days++;
    }

    void incrementSoldLast30Days() {
        soldLast30Days++;
    }

    /**
     * Acumula dias de pátio de um listing vendido.
     * Incrementa também o contador de amostras ({@link #sampleSize()}).
     */
    void addDaysOnLot(double days) {
        totalDaysOnLot += days;
        soldWithDaysOnLot++;
    }

    /**
     * Acumula o preço de um listing (ativo ou vendido, desde que não-ghost).
     * Usado para calcular o preço médio de mercado do modelo.
     */
    void addPrice(BigDecimal price) {
        if (price == null) return;
        totalPrice = totalPrice.add(price);
        priceCount++;
    }

    // ------------------------------------------------------------------ //
    //  Acessores — valores finais para persistência                       //
    // ------------------------------------------------------------------ //

    int activeListingsCount() {
        return activeListingsCount;
    }

    int soldLast7Days() {
        return soldLast7Days;
    }

    int soldLast30Days() {
        return soldLast30Days;
    }

    /**
     * Número de amostras válidas usadas no cálculo de dias de pátio.
     * Indica a confiabilidade estatística da métrica {@link #averageDaysOnLot()}.
     */
    int sampleSize() {
        return soldWithDaysOnLot;
    }

    /**
     * Média de dias de pátio arredondada para 2 casas decimais.
     *
     * @return média ou {@code null} se nenhum listing vendido contribuiu
     */
    BigDecimal averageDaysOnLot() {
        if (soldWithDaysOnLot == 0) {
            return null;
        }
        return BigDecimal.valueOf(totalDaysOnLot / soldWithDaysOnLot)
                .setScale(2, RoundingMode.HALF_UP);
    }

    /**
     * Preço médio de mercado do modelo (baseado em todos os listings não-ghost).
     *
     * @return preço médio com 2 casas decimais ou {@code null} se sem dados de preço
     */
    BigDecimal avgPrice() {
        if (priceCount == 0) {
            return null;
        }
        return totalPrice.divide(BigDecimal.valueOf(priceCount), 2, RoundingMode.HALF_UP);
    }
}