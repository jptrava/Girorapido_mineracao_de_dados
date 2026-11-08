package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.PrivateListing;
import com.girorapido.api.ranking.entity.PrivateTarget;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface PrivateListingRepository extends JpaRepository<PrivateListing, UUID> {

    /** Regras da lista de oportunidades. Filtro nulo = ignorado; {@code search} chega com {@code % _ \} já escapados. */
    String OPPORTUNITY_FILTER = """
                 l.status = com.girorapido.api.ranking.entity.PrivateListingStatus.ACTIVE
             AND l.state = :state
             AND EXISTS (SELECT 1 FROM PrivateTarget t
                          WHERE t.id.state = l.state
                            AND t.id.normalizedModel = l.normalizedModel
                            AND t.id.vehicleYear = l.vehicleYear)
             AND l.lastSeenAt >= :minLastSeen
             AND l.referencePrice > 0
             AND l.price <= l.referencePrice * :maxPriceRatio
             AND (CAST(:city AS string) IS NULL OR l.city = CAST(:city AS string))
             AND (CAST(:brand AS string) IS NULL OR l.brand = CAST(:brand AS string))
             AND (CAST(:search AS string) IS NULL
                  OR UPPER(l.normalizedModel) LIKE CONCAT('%', UPPER(CAST(:search AS string)), '%') ESCAPE '\\'
                  OR CONCAT(UPPER(l.normalizedModel), ' ', CAST(l.vehicleYear AS string))
                     LIKE CONCAT('%', UPPER(CAST(:search AS string)), '%') ESCAPE '\\'
                  OR CONCAT(CAST(l.vehicleYear AS string), ' ', UPPER(l.normalizedModel))
                     LIKE CONCAT('%', UPPER(CAST(:search AS string)), '%') ESCAPE '\\')
            """;

    /** Maior margem em reais primeiro. */
    @Query(value = "SELECT l FROM PrivateListing l WHERE " + OPPORTUNITY_FILTER
            + " ORDER BY (l.referencePrice - l.price) DESC, l.externalId",
            countQuery = "SELECT COUNT(l) FROM PrivateListing l WHERE " + OPPORTUNITY_FILTER)
    Page<PrivateListing> findOpportunities(@Param("state") String state,
                                           @Param("city") String city,
                                           @Param("brand") String brand,
                                           @Param("search") String search,
                                           @Param("minLastSeen") Instant minLastSeen,
                                           @Param("maxPriceRatio") BigDecimal maxPriceRatio,
                                           Pageable pageable);

    /** Todos os anúncios ativos de um alvo: sem corte de desconto, só exige preço de referência para ter margem. */
    @Query(value = """
            SELECT l FROM PrivateListing l
             WHERE l.status = com.girorapido.api.ranking.entity.PrivateListingStatus.ACTIVE
               AND l.state = :state AND l.normalizedModel = :model AND l.vehicleYear = :year
               AND EXISTS (SELECT 1 FROM PrivateTarget t
                            WHERE t.id.state = l.state
                              AND t.id.normalizedModel = l.normalizedModel
                              AND t.id.vehicleYear = l.vehicleYear)
               AND l.lastSeenAt >= :minLastSeen
               AND l.referencePrice > 0
               AND (CAST(:city AS string) IS NULL OR l.city = CAST(:city AS string))
             ORDER BY (l.referencePrice - l.price) DESC, l.externalId
            """)
    Page<PrivateListing> findModelListings(@Param("state") String state,
                                           @Param("model") String model,
                                           @Param("year") int year,
                                           @Param("city") String city,
                                           @Param("minLastSeen") Instant minLastSeen,
                                           Pageable pageable);

    /** Quantidade e maior margem das oportunidades de cada modelo + ano (mesmas regras da lista). */
    @Query("""
            SELECT new com.girorapido.api.ranking.repository.OpportunityModelStats(
                   l.normalizedModel, l.vehicleYear, COUNT(l), MAX(l.referencePrice - l.price))
              FROM PrivateListing l
             WHERE """ + OPPORTUNITY_FILTER + " GROUP BY l.normalizedModel, l.vehicleYear")
    List<OpportunityModelStats> findOpportunityStats(@Param("state") String state,
                                                     @Param("city") String city,
                                                     @Param("brand") String brand,
                                                     @Param("search") String search,
                                                     @Param("minLastSeen") Instant minLastSeen,
                                                     @Param("maxPriceRatio") BigDecimal maxPriceRatio);

    /** Cidades que têm oportunidade na UF: mesmas regras da lista, com os filtros opcionais nulos. */
    @Query("SELECT DISTINCT l.city FROM PrivateListing l WHERE " + OPPORTUNITY_FILTER
            + " AND l.city IS NOT NULL ORDER BY l.city")
    List<String> findOpportunityCities(@Param("state") String state,
                                       @Param("city") String city,
                                       @Param("brand") String brand,
                                       @Param("search") String search,
                                       @Param("minLastSeen") Instant minLastSeen,
                                       @Param("maxPriceRatio") BigDecimal maxPriceRatio);

    /** Marcas que têm oportunidade na UF: mesmas regras da lista, com os filtros opcionais nulos. */
    @Query("SELECT DISTINCT l.brand FROM PrivateListing l WHERE " + OPPORTUNITY_FILTER + " ORDER BY l.brand")
    List<String> findOpportunityBrands(@Param("state") String state,
                                       @Param("city") String city,
                                       @Param("brand") String brand,
                                       @Param("search") String search,
                                       @Param("minLastSeen") Instant minLastSeen,
                                       @Param("maxPriceRatio") BigDecimal maxPriceRatio);

    /** Anúncios ativos de alvos que ainda não têm preço de referência (a FIPE não casou), por modelo + ano. */
    @Query("""
            SELECT new com.girorapido.api.ranking.repository.OpportunityModelStats(
                   l.normalizedModel, l.vehicleYear, COUNT(l), MAX(l.referencePrice - l.price))
              FROM PrivateListing l
             WHERE l.status = com.girorapido.api.ranking.entity.PrivateListingStatus.ACTIVE
               AND l.state = :state
               AND EXISTS (SELECT 1 FROM PrivateTarget t
                            WHERE t.id.state = l.state
                              AND t.id.normalizedModel = l.normalizedModel
                              AND t.id.vehicleYear = l.vehicleYear)
               AND l.lastSeenAt >= :minLastSeen
               AND l.referencePrice IS NULL
               AND (CAST(:city AS string) IS NULL OR l.city = CAST(:city AS string))
             GROUP BY l.normalizedModel, l.vehicleYear
            """)
    List<OpportunityModelStats> findUnpricedStats(@Param("state") String state,
                                                  @Param("city") String city,
                                                  @Param("minLastSeen") Instant minLastSeen);

    /** Alvos dos modelos de uma página (posição no ranking da UF). */
    @Query("SELECT t FROM PrivateTarget t WHERE t.id.state = :state AND t.id.normalizedModel IN :models")
    List<PrivateTarget> findTargets(@Param("state") String state, @Param("models") Collection<String> models);

    /** Top 30 da semana na UF, do primeiro ao último. */
    @Query("SELECT t FROM PrivateTarget t WHERE t.id.state = :state ORDER BY t.rank")
    List<PrivateTarget> findTargetsByState(@Param("state") String state);

    /** A UF tem lista de alvos? Sem alvos, a coleta de particular não cobre a UF. */
    @Query("SELECT CASE WHEN COUNT(t) > 0 THEN true ELSE false END FROM PrivateTarget t WHERE t.id.state = :state")
    boolean hasTargets(@Param("state") String state);
}
