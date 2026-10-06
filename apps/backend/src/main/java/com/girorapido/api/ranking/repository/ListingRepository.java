package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.Listing;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

/** Anúncios ativos exibidos no detalhe de uma linha do ranking. */
public interface ListingRepository extends JpaRepository<Listing, UUID> {

    /** Anúncios ativos da linha. {@code year = 0} = todos os anos; {@code city} nulo = UF inteira. */
    String DETAIL_FILTER = """
                 l.normalizedModel = :model AND l.state = :state
             AND l.status = com.girorapido.api.ranking.entity.ListingStatus.ACTIVE AND l.ghost = false
             AND (:year = 0 OR l.vehicleYear = :year)
             AND (CAST(:city AS string) IS NULL OR l.city = CAST(:city AS string))
            """;

    @Query("SELECT l FROM Listing l WHERE " + DETAIL_FILTER + " ORDER BY l.price, l.id")
    List<Listing> findActiveForDetail(@Param("model") String model, @Param("year") int year,
                                      @Param("state") String state, @Param("city") String city, Limit limit);

    @Query("""
            SELECT new com.girorapido.api.ranking.repository.PriceRangeRow(min(l.price), max(l.price), count(l))
              FROM Listing l
             WHERE """ + DETAIL_FILTER)
    PriceRangeRow priceRange(@Param("model") String model, @Param("year") int year,
                             @Param("state") String state, @Param("city") String city);
}
