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
 *   <li>Listings ativos</li>
 *   <li>Vendas e dias de pátio por janela móvel ({@link #last7Days()}, {@link #last30Days()}) —
 *       vendas fora da janela não entram, então a média não carrega histórico antigo</li>
 *   <li>Preço (ativos + vendidos na janela de 30d) para o preço médio de mercado</li>
 * </ul>
 *
 * <p>Classe package-private — visível apenas dentro do pacote {@code job}.
 */
class MetricAccumulator {

    /**
     * Constante de suavização no denominador do ranking score.
     * Valor 5 foi escolhido empiricamente: baixo o suficiente para não achatar
     * o ranking, alto o suficiente para evitar sensibilidade a outliers
     * (um carro vendido em 1 dia não domina o ranking).
     */
    static final BigDecimal SMOOTHING_CONSTANT = new BigDecimal("5");

    private int activeListingsCount;

    private final SalesWindow last7Days = new SalesWindow();
    private final SalesWindow last30Days = new SalesWindow();

    private BigDecimal totalPrice = BigDecimal.ZERO;
    private int priceCount;

    // ------------------------------------------------------------------ //
    //  Mutadores — chamados pelo GiroEngineJob durante a agregação        //
    // ------------------------------------------------------------------ //

    void incrementActive() {
        activeListingsCount++;
    }

    /**
     * Acumula o preço de um listing (ativo ou vendido na janela, desde que não-ghost).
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

    SalesWindow last7Days() {
        return last7Days;
    }

    SalesWindow last30Days() {
        return last30Days;
    }

    /**
     * Preço médio de mercado do modelo.
     *
     * @return preço médio com 2 casas decimais ou {@code null} se sem dados de preço
     */
    BigDecimal avgPrice() {
        if (priceCount == 0) {
            return null;
        }
        return totalPrice.divide(BigDecimal.valueOf(priceCount), 2, RoundingMode.HALF_UP);
    }

    /** Vendas e dias de pátio dentro de uma janela móvel. */
    static class SalesWindow {

        private int sold;
        private double totalDaysOnLot;

        void addSale(double daysOnLot) {
            sold++;
            totalDaysOnLot += daysOnLot;
        }

        int sold() {
            return sold;
        }

        /**
         * Média de dias de pátio arredondada para 2 casas decimais.
         *
         * @return média ou {@code null} se não houve venda na janela
         */
        BigDecimal averageDaysOnLot() {
            if (sold == 0) {
                return null;
            }
            return BigDecimal.valueOf(totalDaysOnLot / sold).setScale(2, RoundingMode.HALF_UP);
        }

        /**
         * Premia maior volume e menor tempo de pátio na janela:
         * <pre>
         *   score = vendas / (média de dias de pátio + 5)
         * </pre>
         * Sem vendas na janela, o score é 0.
         */
        BigDecimal rankingScore() {
            if (sold == 0) {
                return BigDecimal.ZERO.setScale(4);
            }
            return BigDecimal.valueOf(sold)
                    .divide(averageDaysOnLot().add(SMOOTHING_CONSTANT), 4, RoundingMode.HALF_UP);
        }
    }
}
