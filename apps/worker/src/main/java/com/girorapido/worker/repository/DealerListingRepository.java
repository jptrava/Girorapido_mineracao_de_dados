package com.girorapido.worker.repository;

import com.girorapido.worker.entity.DealerListing;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface DealerListingRepository extends JpaRepository<DealerListing, UUID> {

    Optional<DealerListing> findByPortalAndExternalId(String portal, String externalId);

    /** Mesma busca com a linha travada ({@code SELECT … FOR UPDATE}): regras de status (docs/dados.md, 2.8). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM DealerListing l WHERE l.portal = :portal AND l.externalId = :externalId")
    Optional<DealerListing> findForUpdate(@Param("portal") String portal, @Param("externalId") String externalId);

    /** Marca como ghost os anúncios ativos não vistos desde {@code threshold}. */
    @Modifying
    @Query("""
            UPDATE DealerListing l SET l.isGhost = true
             WHERE l.status = com.girorapido.worker.entity.ListingStatus.ACTIVE
               AND l.isGhost = false
               AND l.lastSeenAt < :threshold
            """)
    int markGhostsNotSeenSince(@Param("threshold") Instant threshold);
}
