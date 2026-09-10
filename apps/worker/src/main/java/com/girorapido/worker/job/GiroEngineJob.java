package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.repository.DealerListingRepository;
import com.girorapido.worker.repository.ModelMarketMetricRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Job principal de cálculo de métricas de mercado.
 *
 * <p>Agrega dados de todos os listings (ACTIVE + SOLD, excluindo ghosts) e persiste
 * na tabela {@code model_market_metrics} via upsert atômico.
 *
 * <h2>Fórmula do Ranking Score</h2>
 * <pre>
 *   score = (sold7d × 0.6 + sold30d × 0.4) / (avgDaysOnLot + SMOOTHING_CONSTANT)
 * </pre>
 *
 * <p>O {@code SMOOTHING_CONSTANT} (5) evita divisão por zero e suaviza modelos com
 * poucas amostras — impede que um carro vendido em 1 dia domine o ranking.
 * Quanto <b>menor</b> o tempo médio de pátio e <b>maior</b> o volume de vendas,
 * maior o score → modelo com alto giro.
 */
@Component
public class GiroEngineJob {

    private static final Logger logger = LoggerFactory.getLogger(GiroEngineJob.class);

    // --- Pesos da fórmula de ranking ---
    private static final BigDecimal SEVEN_DAY_WEIGHT = new BigDecimal("0.6");
    private static final BigDecimal THIRTY_DAY_WEIGHT = new BigDecimal("0.4");

    /**
     * Constante de suavização no denominador da fórmula de ranking.
     * Valor 5 foi escolhido empiricamente: baixo o suficiente para não achatar
     * o ranking, alto o suficiente para evitar sensibilidade a outliers.
     */
    private static final BigDecimal SMOOTHING_CONSTANT = new BigDecimal("5");

    private final DealerListingRepository dealerListingRepository;
    private final ModelMarketMetricRepository modelMarketMetricRepository;

    public GiroEngineJob(DealerListingRepository dealerListingRepository,
                         ModelMarketMetricRepository modelMarketMetricRepository) {
        this.dealerListingRepository = dealerListingRepository;
        this.modelMarketMetricRepository = modelMarketMetricRepository;
    }

    @Scheduled(cron = "0 */30 * * * *")
    @Transactional
    public void calculateMarketMetrics() {

        Instant now = Instant.now();

        List<DealerListing> listings = dealerListingRepository
                .findByStatusIn(List.of(ListingStatus.ACTIVE, ListingStatus.SOLD));

        Map<MetricKey, MetricAccumulator> metrics = aggregate(listings, now);

        persist(metrics, now);

        logger.info("GiroEngineJob completed. listings={}, metrics={}", listings.size(), metrics.size());
    }

    // ------------------------------------------------------------------ //
    //  Agregação                                                          //
    // ------------------------------------------------------------------ //

    private Map<MetricKey, MetricAccumulator> aggregate(List<DealerListing> listings, Instant now) {

        Map<MetricKey, MetricAccumulator> metrics = new HashMap<>();

        Instant sevenDaysAgo = now.minus(Duration.ofDays(7));
        Instant thirtyDaysAgo = now.minus(Duration.ofDays(30));

        for (DealerListing listing : listings) {
            if (listing.isGhost()) { continue; }

            MetricKey key = new MetricKey(listing.getNormalizedModel(), listing.getLocation());

            MetricAccumulator accumulator = metrics.computeIfAbsent(key, ignored -> new MetricAccumulator());

            // Preço é acumulado para TODOS os listings não-ghost (ativo + vendido)
            accumulator.addPrice(listing.getPrice());

            if (listing.getStatus() == ListingStatus.ACTIVE) {
                accumulator.incrementActive();
            } else if (listing.getStatus() == ListingStatus.SOLD) {
                if (listing.getSoldAt() == null) { continue; }

                Instant soldAt = listing.getSoldAt();

                if (!soldAt.isBefore(thirtyDaysAgo)) {
                    accumulator.incrementSoldLast30Days();
                }

                if (!soldAt.isBefore(sevenDaysAgo)) {
                    accumulator.incrementSoldLast7Days();
                }

                Duration daysOnLot = Duration.between(listing.getFirstSeenAt(), soldAt);

                accumulator.addDaysOnLot(daysOnLot.toSeconds() / 86400.0);
            }
        }

        return metrics;
    }

    // ------------------------------------------------------------------ //
    //  Persistência                                                       //
    // ------------------------------------------------------------------ //

    private void persist(Map<MetricKey, MetricAccumulator> metrics, Instant updatedAt) {
        for (Map.Entry<MetricKey, MetricAccumulator> entry : metrics.entrySet()) {
            MetricKey key = entry.getKey();
            MetricAccumulator accumulator = entry.getValue();

            BigDecimal averageDaysOnLot = accumulator.averageDaysOnLot();
            BigDecimal rankingScore = calculateRankingScore(accumulator, averageDaysOnLot);

            modelMarketMetricRepository.upsert(
                    key.normalizedModel(),
                    key.location(),
                    averageDaysOnLot,
                    accumulator.activeListingsCount(),
                    accumulator.soldLast7Days(),
                    accumulator.soldLast30Days(),
                    rankingScore,
                    accumulator.sampleSize(),
                    accumulator.avgPrice(),
                    updatedAt
            );
        }
    }

    // ------------------------------------------------------------------ //
    //  Fórmula de ranking                                                 //
    // ------------------------------------------------------------------ //

    /**
     * Calcula o ranking score corrigido:
     * <pre>
     *   score = (sold7d × 0.6 + sold30d × 0.4) / (avgDaysOnLot + 5)
     * </pre>
     *
     * <p>Se {@code avgDaysOnLot} for null (sem vendas com daysOnLot), o denominador
     * é apenas o {@link #SMOOTHING_CONSTANT}. Na prática, isso só ocorre quando
     * não há vendas — o numerador também é 0, resultando em score 0.
     */
    private BigDecimal calculateRankingScore(MetricAccumulator accumulator, BigDecimal averageDaysOnLot) {
        BigDecimal weightedSales = BigDecimal.valueOf(accumulator.soldLast7Days())
                .multiply(SEVEN_DAY_WEIGHT)
                .add(BigDecimal.valueOf(accumulator.soldLast30Days()).multiply(THIRTY_DAY_WEIGHT));

        BigDecimal denominator = (averageDaysOnLot != null ? averageDaysOnLot : BigDecimal.ZERO)
                .add(SMOOTHING_CONSTANT);

        return weightedSales.divide(denominator, 4, RoundingMode.HALF_UP);
    }

    // ------------------------------------------------------------------ //
    //  Chave de agrupamento                                               //
    // ------------------------------------------------------------------ //

    private record MetricKey(
            String normalizedModel,
            String location
    ) {}
}
