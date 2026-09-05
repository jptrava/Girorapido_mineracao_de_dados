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

@Component
public class GiroEngineJob {
    // Job principal, gerador de métricas para a tabela de 'ModelMarketMetric'
    // TODO: atualizar o processamento do job de acordo com as métricas escolhidas para o dashboard -> MetricAccumulator class
    // TODO: depois que atualizar as métricas, atualizar a entity da classe ModelMaketMetric/ModelMaketMetricId e seu .sql no banco

    private static final Logger logger = LoggerFactory.getLogger(GiroEngineJob.class);

    // utilizando uma lógica de pesos de acordo com o tempo de anuncio
    private static final BigDecimal SEVEN_DAY_WEIGHT = new BigDecimal("0.6");
    private static final BigDecimal THIRTY_DAY_WEIGHT = new BigDecimal("0.4");

    private final DealerListingRepository dealerListingRepository;
    private final ModelMarketMetricRepository modelMarketMetricRepository;

    public GiroEngineJob(DealerListingRepository dealerListingRepository, ModelMarketMetricRepository modelMarketMetricRepository) {
        this.dealerListingRepository = dealerListingRepository;
        this.modelMarketMetricRepository = modelMarketMetricRepository;
    }

    @Scheduled(cron = "0 */30 * * * *")
    @Transactional
    public void calculateMarketMetrics() {

        Instant now = Instant.now();

        List<DealerListing> listings = dealerListingRepository.findByStatusIn(List.of(ListingStatus.ACTIVE, ListingStatus.SOLD));

        Map<MetricKey, MetricAccumulator> metrics = aggregate(listings, now);

        persist(metrics, now);

        logger.info("GiroEngineJob completed. listings={}, metrics={}", listings.size(), metrics.size());
    }

    private Map<MetricKey, MetricAccumulator> aggregate(List<DealerListing> listings, Instant now) {

        Map<MetricKey, MetricAccumulator> metrics = new HashMap<>();

        Instant sevenDaysAgo = now.minus(Duration.ofDays(7));
        Instant thirtyDaysAgo = now.minus(Duration.ofDays(30));

        for (DealerListing listing : listings) {
            if (listing.isGhost()) { continue; }

            MetricKey key = new MetricKey(listing.getNormalizedModel(), listing.getLocation());

            MetricAccumulator accumulator = metrics.computeIfAbsent(key, ignored -> new MetricAccumulator());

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

    private void persist(Map<MetricKey, MetricAccumulator> metrics, Instant updatedAt) {
        for (Map.Entry<MetricKey, MetricAccumulator> entry : metrics.entrySet()) {
            MetricKey key = entry.getKey();
            MetricAccumulator accumulator = entry.getValue();

            BigDecimal averageDaysOnLot = accumulator.averageDaysOnLot();

            BigDecimal rankingScore = calculateRankingScore(accumulator);

            modelMarketMetricRepository.upsert(key.normalizedModel(), key.location(), averageDaysOnLot, accumulator.activeListingsCount(), accumulator.soldLast7Days(), accumulator.soldLast30Days(), rankingScore, updatedAt);
        }
    }

    private BigDecimal calculateRankingScore(MetricAccumulator accumulator) {

        return BigDecimal.valueOf(accumulator.soldLast7Days()).multiply(SEVEN_DAY_WEIGHT).add(BigDecimal.valueOf(accumulator.soldLast30Days()).multiply(THIRTY_DAY_WEIGHT)).setScale(4, RoundingMode.HALF_UP);
    }

    private record MetricKey(
            String normalizedModel,
            String location
    ) {}
}
