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

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Job principal de cálculo de métricas de mercado.
 *
 * <p>Agrega os anúncios ativos e os vendidos nos últimos 30 dias (excluindo ghosts) em duas
 * janelas móveis — 7d e 30d — e persiste em {@code model_market_metrics} via upsert atômico.
 * Vendas fora da janela não entram na média, então o giro de hoje não carrega histórico antigo.
 * Métricas que a rodada não recalculou são removidas — exceto quando a base vem vazia,
 * caso em que a rodada é ignorada para não apagar o read model por falha a montante.
 *
 * <h2>Fórmula do Ranking Score (por janela)</h2>
 * <pre>
 *   score = vendas na janela / (média de dias de pátio na janela + 5)
 * </pre>
 * Ver {@link MetricAccumulator.SalesWindow#rankingScore()}.
 */
@Component
public class GiroEngineJob {

    private static final Logger logger = LoggerFactory.getLogger(GiroEngineJob.class);

    private static final double SECONDS_PER_DAY = 86_400.0;

    private final DealerListingRepository dealerListingRepository;
    private final ModelMarketMetricRepository modelMarketMetricRepository;

    public GiroEngineJob(DealerListingRepository dealerListingRepository,
                         ModelMarketMetricRepository modelMarketMetricRepository) {
        this.dealerListingRepository = dealerListingRepository;
        this.modelMarketMetricRepository = modelMarketMetricRepository;
    }

    /** Roda 2 min após o boot (métricas frescas após deploy/seed) e depois a cada 30 min. */
    @Scheduled(initialDelayString = "PT2M", fixedDelayString = "PT30M")
    @Transactional
    public void calculateMarketMetrics() {

        Instant now = Instant.now();

        List<DealerListing> listings = dealerListingRepository
                .findForMetrics(now.minus(Duration.ofDays(30)));

        // Base vazia indica falha a montante (ingestão parada, tabela truncada), não mercado vazio:
        // preserva as últimas métricas válidas em vez de apagar o read model inteiro.
        if (listings.isEmpty()) {
            logger.warn("GiroEngineJob skipped: no ACTIVE or recently SOLD listings; keeping previous metrics.");
            return;
        }

        Map<MetricKey, MetricAccumulator> metrics = aggregate(listings, now);

        persist(metrics, now);

        int removed = modelMarketMetricRepository.deleteNotUpdatedSince(now);

        logger.info("GiroEngineJob completed. listings={}, metrics={}, removed={}",
                listings.size(), metrics.size(), removed);
    }

    // ------------------------------------------------------------------ //
    //  Agregação                                                          //
    // ------------------------------------------------------------------ //

    /**
     * Agrupa por (modelo, UF). Vendas contam nas janelas de 7d/30d conforme {@code soldAt};
     * vendas mais antigas que 30d, sem datas ou com duração negativa são descartadas.
     */
    static Map<MetricKey, MetricAccumulator> aggregate(List<DealerListing> listings, Instant now) {

        Map<MetricKey, MetricAccumulator> metrics = new HashMap<>();

        Instant sevenDaysAgo = now.minus(Duration.ofDays(7));
        Instant thirtyDaysAgo = now.minus(Duration.ofDays(30));

        for (DealerListing listing : listings) {
            if (listing.isGhost()) { continue; }

            MetricKey key = new MetricKey(listing.getNormalizedModel(), listing.getLocation());

            if (listing.getStatus() == ListingStatus.ACTIVE) {
                MetricAccumulator accumulator = metrics.computeIfAbsent(key, ignored -> new MetricAccumulator());
                accumulator.incrementActive();
                accumulator.addPrice(listing.getPrice());
                continue;
            }

            Instant soldAt = listing.getSoldAt();
            if (listing.getStatus() != ListingStatus.SOLD || soldAt == null || listing.getFirstSeenAt() == null
                    || soldAt.isBefore(thirtyDaysAgo)) {
                continue;
            }

            double daysOnLot = Duration.between(listing.getFirstSeenAt(), soldAt).toSeconds() / SECONDS_PER_DAY;
            if (daysOnLot < 0) { continue; }

            MetricAccumulator accumulator = metrics.computeIfAbsent(key, ignored -> new MetricAccumulator());
            accumulator.addPrice(listing.getPrice());
            accumulator.last30Days().addSale(daysOnLot);
            if (!soldAt.isBefore(sevenDaysAgo)) {
                accumulator.last7Days().addSale(daysOnLot);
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
            MetricAccumulator.SalesWindow last7Days = accumulator.last7Days();
            MetricAccumulator.SalesWindow last30Days = accumulator.last30Days();

            modelMarketMetricRepository.upsert(
                    key.normalizedModel(),
                    key.location(),
                    last7Days.averageDaysOnLot(),
                    last30Days.averageDaysOnLot(),
                    accumulator.activeListingsCount(),
                    last7Days.sold(),
                    last30Days.sold(),
                    last7Days.rankingScore(),
                    last30Days.rankingScore(),
                    accumulator.avgPrice(),
                    updatedAt
            );
        }
    }

    // ------------------------------------------------------------------ //
    //  Chave de agrupamento                                               //
    // ------------------------------------------------------------------ //

    record MetricKey(
            String normalizedModel,
            String location
    ) {}
}
