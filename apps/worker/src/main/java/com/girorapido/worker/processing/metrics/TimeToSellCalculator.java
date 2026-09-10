package com.girorapido.worker.processing.metrics;

import com.girorapido.worker.entity.DealerListing;

import java.time.Duration;
import java.util.List;

/**
 * Calcula o tempo médio de venda (dias de pátio) a partir de uma lista de anúncios.
 *
 * <p><b>Pipeline de qualidade de dados</b> — cada listing passa por 4 filtros antes
 * de entrar no cálculo:
 * <ol>
 *   <li><b>Ghost</b>: anúncios fantasma ({@code isGhost = true}) são descartados —
 *       dados potencialmente corrompidos ou duplicados.</li>
 *   <li><b>SoldAt nulo</b>: sem data de venda, impossível calcular duração.</li>
 *   <li><b>FirstSeenAt nulo</b>: sem ponto de partida, impossível calcular duração.</li>
 *   <li><b>Duração negativa</b>: {@code soldAt < firstSeenAt} indica inconsistência
 *       de dados (scraper com timestamp errado). Descartado silenciosamente.</li>
 * </ol>
 *
 * <p><b>Decisões de design:</b>
 * <ul>
 *   <li>Classe <b>stateless</b> e <b>sem dependências Spring</b> — lógica pura, testável
 *       isoladamente sem contexto de aplicação.</li>
 *   <li>Aceita qualquer lista de {@link DealerListing} (ACTIVE, SOLD, mixed) e filtra
 *       internamente. O caller não precisa pré-filtrar — princípio de robustez
 *       (lei de Postel: "be liberal in what you accept").</li>
 *   <li>Retorna {@link TimeToSellResult#empty()} para listas sem amostras válidas,
 *       nunca {@code null} — elimina NullPointerException no caller.</li>
 *   <li>Duração calculada em dias fracionários ({@code seconds / 86400.0}) para
 *       preservar granularidade — um carro vendido em 18h registra 0.75 dias,
 *       não 0 ou 1.</li>
 * </ul>
 *
 * <p>Uso típico:
 * <pre>{@code
 * TimeToSellCalculator calculator = new TimeToSellCalculator();
 * TimeToSellResult result = calculator.calculate(soldListings);
 *
 * if (result.hasData() && !result.isLowSample()) {
 *     metric.setAverageDaysOnLot(result.averageDaysOnLotAsBigDecimal());
 * }
 * }</pre>
 */
public class TimeToSellCalculator {

    private static final double SECONDS_PER_DAY = 86_400.0;

    /**
     * Calcula o tempo médio de venda a partir de uma lista de anúncios.
     *
     * @param listings lista de anúncios (pode conter ativos, vendidos, ghosts — tudo é filtrado)
     * @return resultado com média, tamanho da amostra e flag de confiabilidade; nunca {@code null}
     */
    public TimeToSellResult calculate(List<DealerListing> listings) {
        if (listings == null || listings.isEmpty()) {
            return TimeToSellResult.empty();
        }

        double totalDays = 0.0;
        int validSamples = 0;

        for (DealerListing listing : listings) {
            // Filtro 1: descartar ghosts
            if (listing.isGhost()) continue;

            // Filtro 2: sem data de venda → impossível calcular
            if (listing.getSoldAt() == null) continue;

            // Filtro 3: sem data de primeira aparição → impossível calcular
            if (listing.getFirstSeenAt() == null) continue;

            // Cálculo da duração em dias fracionários
            double daysOnLot = Duration.between(listing.getFirstSeenAt(), listing.getSoldAt())
                    .toSeconds() / SECONDS_PER_DAY;

            // Filtro 4: duração negativa → inconsistência de dados
            if (daysOnLot < 0) continue;

            totalDays += daysOnLot;
            validSamples++;
        }

        if (validSamples == 0) {
            return TimeToSellResult.empty();
        }

        return TimeToSellResult.of(totalDays / validSamples, validSamples);
    }
}
