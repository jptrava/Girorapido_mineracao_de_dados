package com.girorapido.worker.repository;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.Optional;
import java.util.List;
import java.util.UUID;

public interface DealerListingRepository extends JpaRepository<DealerListing, UUID> {
    Optional<DealerListing> findByPortalAndExternalId(String portal, String externalId);
    List<DealerListing> findByStatusAndLastSeenAtBefore(ListingStatus status, Instant threshold);
    List<DealerListing> findByStatusAndLastSeenAtBeforeAndIsGhostFalse(ListingStatus status, Instant threshold);
    List<DealerListing> findByStatusIn(Collection<ListingStatus> statuses);
}
