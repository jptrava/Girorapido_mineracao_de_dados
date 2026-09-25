package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ModelMarketMetricRepository
        extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {

    /**
     * Consulta original — retrocompatível, sem filtros adicionais.
     * Usada quando nenhum filtro opcional é passado.
     */
    Page<ModelMarketMetric>
    findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
            String location,
            Pageable pageable
    );

    /**
     * Consulta filtrada para o endpoint {@code GET /ranking} server-side.
     *
     * <p>Filtra métricas pelo {@code location} (UF) e, opcionalmente, pelos demais parâmetros:
     * <ul>
     *   <li>{@code city}   — pelo menos um listing ativo da métrica deve estar na cidade</li>
     *   <li>{@code search} — busca parcial case-insensitive no normalized_model</li>
     *   <li>{@code minDays}/{@code maxDays} — faixa de average_days_on_lot</li>
     * </ul>
     *
     * <p>Quando um parâmetro é {@code null}, o predicado correspondente é ignorado.
     */
    @Query("""
            SELECT m
              FROM ModelMarketMetric m
             WHERE m.id.location = :location
               AND m.averageDaysOnLot IS NOT NULL
               AND (CAST(:search AS string) IS NULL OR UPPER(m.id.normalizedModel) LIKE CONCAT('%', UPPER(CAST(:search AS string)), '%'))
               AND (:minDays IS NULL OR m.averageDaysOnLot >= :minDays)
               AND (:maxDays IS NULL OR m.averageDaysOnLot <= :maxDays)
               AND (:minOffers IS NULL OR m.sampleSize >= :minOffers)
               AND (:minPrice IS NULL OR m.avgPrice >= :minPrice)
               AND (:maxPrice IS NULL OR m.avgPrice <= :maxPrice)
               AND (CAST(:city AS string) IS NULL OR EXISTS (
                       SELECT 1 FROM Listing l
                        WHERE l.normalizedModel = m.id.normalizedModel
                          AND l.location = m.id.location
                          AND l.city = :city
                          AND l.status = com.girorapido.api.ranking.entity.ListingStatus.ACTIVE
                          AND l.ghost = false
                   ))
            """)
    Page<ModelMarketMetric> findByFilters(
            @Param("location") String location,
            @Param("city") String city,
            @Param("search") String search,
            @Param("minDays") java.math.BigDecimal minDays,
            @Param("maxDays") java.math.BigDecimal maxDays,
            @Param("minOffers") Integer minOffers,
            @Param("minPrice") java.math.BigDecimal minPrice,
            @Param("maxPrice") java.math.BigDecimal maxPrice,
            Pageable pageable
    );
}