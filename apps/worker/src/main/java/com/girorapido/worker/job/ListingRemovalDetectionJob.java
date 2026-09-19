package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import com.girorapido.worker.repository.DealerListingRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

@Component
public class ListingRemovalDetectionJob {
    // Job que roda via cron, vai atualizar os status para SOLD do que não for achado em novs scrappers
    // TODO: implementar regra de isGhost em futuras versões

    private static final Logger logger = LoggerFactory.getLogger(ListingRemovalDetectionJob.class);

    private static final int MISSED_CHECKS_BEFORE_SOLD = 3;
    private static final long GHOST_DAYS = 60;

    private final DealerListingRepository dealerListingRepository;

    @Value("${app.scraping.removing-interval-hours}")
    private long scrapingIntervalHours;

    @Value("${app.scraping.auto-mark-sold-enabled:false}")
    private boolean autoMarkSoldEnabled;

    public ListingRemovalDetectionJob(DealerListingRepository dealerListingRepository) {
        this.dealerListingRepository = dealerListingRepository;
    }

    // Frequencia de execução do job, não do scrapper, o SpringBoot roda automaticamente
    @Scheduled(cron = "0 0 */6 * * *")
    @Transactional
    public void detectRemovedListings() {

        Instant now = Instant.now();

        Duration expectedInterval = Duration.ofHours(scrapingIntervalHours);

        Instant soldThreshold = now.minus(expectedInterval.multipliedBy(MISSED_CHECKS_BEFORE_SOLD));

        Instant ghostThreshold = now.minus(Duration.ofDays(GHOST_DAYS));

        if (autoMarkSoldEnabled) {
            markListingsAsSold(soldThreshold);
        } else {
            logger.debug("Auto-marking listings as SOLD is disabled (managed by active status checker).");
        }

        markListingsAsGhost(ghostThreshold);
    }

    private void markListingsAsSold(Instant threshold) {

        List<DealerListing> listings = dealerListingRepository.findByStatusAndLastSeenAtBefore(ListingStatus.ACTIVE, threshold);

        for (DealerListing listing : listings) {
            listing.markSold(listing.getLastSeenAt());
        }

        logger.info("Listing removal detection completed. {} listings marked as SOLD.", listings.size());
    }

    private void markListingsAsGhost(Instant threshold) {

        List<DealerListing> listings = dealerListingRepository.findByStatusAndLastSeenAtBeforeAndIsGhostFalse(ListingStatus.ACTIVE, threshold);

        for (DealerListing listing : listings) {
            listing.markGhost();
        }

        logger.info("Ghost listing detection completed. {} listings marked as ghost.", listings.size());
    }
}