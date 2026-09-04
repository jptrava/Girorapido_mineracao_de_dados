package com.girorapido.worker.repository;

import com.girorapido.worker.entity.DealerListing;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface DealerListingRepository extends JpaRepository<DealerListing, UUID> {
    Optional<DealerListing> findByPortalAndExternalId(String portal, String externalId);
}
