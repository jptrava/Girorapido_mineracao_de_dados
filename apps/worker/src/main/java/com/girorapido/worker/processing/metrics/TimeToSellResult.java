package com.girorapido.worker.processing.metrics;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * Resultado imutável do cálculo de tempo médio de venda (dias de pátio).
 *
 * <p>Encapsula não apenas o valor calculado, mas metadados de qualidade estatística
 * que permitem ao consumidor decidir se o resultado é confiável o suficiente
 * para exibição ou tomada de decisão.
 *
 * <p>Design decisions:
 * <ul>
 *   <li>{@code averageDaysOnLot} como {@code double} — precisão suficiente para dias fracionários,
 *       sem overhead de BigDecimal para cálculo intermediário.</li>
 *   <li>{@code isLowSample} calculado centralmente via {@link #LOW_SAMPLE_THRESHOLD} —
 *       garante que todos os consumers usem o mesmo critério.</li>
 *   <li>Instância {@link #EMPTY} reutilizada — evita alocação para o caso degenerado (lista vazia).</li>
 * </ul>
 *
 * @param averageDaysOnLot média aritmética de dias entre firstSeenAt e soldAt
 * @param sampleSize       quantidade de amostras válidas usadas no cálculo
 * @param isLowSample      {@code true} quando {@code sampleSize < LOW_SAMPLE_THRESHOLD}
 */
public record TimeToSellResult(
        double averageDaysOnLot,
        int sampleSize,
        boolean isLowSample
) {

    /**
     * Mínimo de amostras para considerar o resultado estatisticamente relevante.
     * Abaixo disso, o dashboard deve sinalizar visualmente (ex.: asterisco, tooltip).
     */
    public static final int LOW_SAMPLE_THRESHOLD = 3;

    /** Singleton para resultado sem dados — evita instanciar objetos para listas vazias. */
    private static final TimeToSellResult EMPTY = new TimeToSellResult(0.0, 0, true);

    /**
     * Resultado vazio canônico. Retornado quando não há amostras válidas.
     * {@code hasData()} retorna {@code false}.
     */
    public static TimeToSellResult empty() {
        return EMPTY;
    }

    /**
     * Factory method principal. Calcula {@code isLowSample} automaticamente.
     *
     * @param averageDaysOnLot média calculada pelo {@link TimeToSellCalculator}
     * @param sampleSize       número de amostras que passaram nos filtros de qualidade
     * @return resultado imutável com flag de confiabilidade
     * @throws IllegalArgumentException se {@code averageDaysOnLot < 0} ou {@code sampleSize < 0}
     */
    public static TimeToSellResult of(double averageDaysOnLot, int sampleSize) {
        if (averageDaysOnLot < 0) {
            throw new IllegalArgumentException("averageDaysOnLot must be >= 0, got: " + averageDaysOnLot);
        }
        if (sampleSize < 0) {
            throw new IllegalArgumentException("sampleSize must be >= 0, got: " + sampleSize);
        }
        if (sampleSize == 0) {
            return EMPTY;
        }
        return new TimeToSellResult(averageDaysOnLot, sampleSize, sampleSize < LOW_SAMPLE_THRESHOLD);
    }

    /** {@code true} quando há pelo menos uma amostra válida no cálculo. */
    public boolean hasData() {
        return sampleSize > 0;
    }

    /**
     * Média como {@link BigDecimal} com 2 casas decimais.
     * Conveniência para persistência e serialização (compatível com colunas NUMERIC(10,2)).
     *
     * @return média arredondada ou {@code null} se não há dados
     */
    public BigDecimal averageDaysOnLotAsBigDecimal() {
        if (!hasData()) return null;
        return BigDecimal.valueOf(averageDaysOnLot).setScale(2, RoundingMode.HALF_UP);
    }
}
