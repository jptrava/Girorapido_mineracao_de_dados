package com.girorapido.worker.repository;

import com.girorapido.worker.entity.PrivateListing;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

/** Anúncios de particular (OLX). Tabela própria: nada daqui entra no cálculo de giro. */
public interface PrivateListingRepository extends JpaRepository<PrivateListing, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM PrivateListing l WHERE l.externalId = :externalId")
    Optional<PrivateListing> findForUpdate(@Param("externalId") String externalId);

    /** Troca por alvo: apaga os anúncios do alvo que a busca não devolveu. {@code keep} não pode ser vazio. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            DELETE FROM PrivateListing l
             WHERE l.state = :state AND l.normalizedModel = :model AND l.vehicleYear = :year
               AND l.externalId NOT IN :keep
            """)
    int deleteTargetListingsNotIn(@Param("state") String state, @Param("model") String model,
                                  @Param("year") int year, @Param("keep") Collection<String> keep);

    /** Busca bem-sucedida sem nenhum anúncio de particular: o alvo fica vazio. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM PrivateListing l WHERE l.state = :state AND l.normalizedModel = :model AND l.vehicleYear = :year")
    int deleteTargetListings(@Param("state") String state, @Param("model") String model, @Param("year") int year);

    /** Anúncios de alvos que saíram do top 30 da semana. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            DELETE FROM PrivateListing l
             WHERE NOT EXISTS (SELECT 1 FROM PrivateTarget t
                                WHERE t.id.state = l.state
                                  AND t.id.normalizedModel = l.normalizedModel
                                  AND t.id.vehicleYear = l.vehicleYear)
            """)
    int deleteWithoutTarget();
}
