package com.girorapido.worker.repository;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.List;
import java.util.UUID;

public interface DealerListingRepository extends JpaRepository<DealerListing, UUID> {
    Optional<DealerListing> findByPortalAndExternalId(String portal, String externalId);
    List<DealerListing> findByStatusAndLastSeenAtBefore(ListingStatus status, Instant threshold);
    List<DealerListing> findByStatusAndLastSeenAtBeforeAndIsGhostFalse(ListingStatus status, Instant threshold);

    /** Anúncios ativos + vendidos a partir de {@code soldSince}: a base do cálculo das janelas de giro. */
    @Query("""
            SELECT l FROM DealerListing l
             WHERE l.isGhost = false
               AND (l.status = com.girorapido.worker.entity.ListingStatus.ACTIVE
                    OR (l.status = com.girorapido.worker.entity.ListingStatus.SOLD AND l.soldAt >= :soldSince))
            """)
    List<DealerListing> findForMetrics(@Param("soldSince") Instant soldSince);
}
