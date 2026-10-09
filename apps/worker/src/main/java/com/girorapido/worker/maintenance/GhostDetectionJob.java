package com.girorapido.worker.maintenance;

import com.girorapido.worker.repository.DealerListingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

/**
 * Marca como ghost os anúncios ativos não vistos há {@link #GHOST_AFTER} (ficam fora das métricas).
 * SOLD vem só do checker, via evento {@code listing.removed}; um ghost visto de novo volta ao normal.
 */
@Component
public class GhostDetectionJob {

    private static final Logger logger = LoggerFactory.getLogger(GhostDetectionJob.class);

    static final Duration GHOST_AFTER = Duration.ofDays(60);

    private final DealerListingRepository listingRepository;

    public GhostDetectionJob(DealerListingRepository listingRepository) {
        this.listingRepository = listingRepository;
    }

    @Scheduled(cron = "0 0 */6 * * *")
    @Transactional
    public void markGhosts() {
        int marked = listingRepository.markGhostsNotSeenSince(Instant.now().minus(GHOST_AFTER));
        logger.info("Detecção de ghost concluída. {} anúncios marcados.", marked);
    }
}
