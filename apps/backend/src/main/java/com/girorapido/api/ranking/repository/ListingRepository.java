package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.Listing;
import com.girorapido.api.ranking.entity.ListingStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface ListingRepository extends JpaRepository<Listing, UUID> {

    List<Listing> findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
            String normalizedModel,
            String location,
            ListingStatus status
    );

    /**
     * Retorna cidades distintas (não-nulas) que têm anúncios para uma determinada UF (location).
     * Usado pelo endpoint {@code GET /ranking/cities?region=SP}.
     */
    @Query("""
            SELECT DISTINCT l.city
              FROM Listing l
             WHERE l.location = :location
               AND l.city IS NOT NULL
               AND l.city <> ''
             ORDER BY l.city ASC
            """)
    List<String> findDistinctCitiesByLocation(@Param("location") String location);
}