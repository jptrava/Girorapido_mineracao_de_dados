package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.Listing;
import com.girorapido.api.ranking.entity.ListingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ListingRepository extends JpaRepository<Listing, UUID> {

    List<Listing> findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
            String normalizedModel,
            String location,
            ListingStatus status
    );
}