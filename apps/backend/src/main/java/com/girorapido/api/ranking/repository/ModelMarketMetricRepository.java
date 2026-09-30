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
     * Consulta filtrada para o endpoint {@code GET /ranking} server-side.
     *
     * <p>Filtra métricas pelo {@code location} (UF) e, opcionalmente, pelos demais parâmetros.
     * {@code weekly} escolhe a janela (7d ou 30d) usada pelos filtros de dias e de vendas.
     * Modelos sem venda na janela também são retornados (média nula).
     * <ul>
     *   <li>{@code city}   — pelo menos um listing ativo da métrica deve estar na cidade</li>
     *   <li>{@code search} — busca parcial case-insensitive no normalized_model</li>
     *   <li>{@code minDays}/{@code maxDays} — faixa da média de dias de pátio da janela</li>
     *   <li>{@code minSales} — mínimo de vendas na janela</li>
     *   <li>{@code brand}  — prefixo do normalized_model (catálogo vehicle_models usa {@code brand || ' ' || model})</li>
     *   <li>{@code minYear}/{@code maxYear} — pelo menos um listing ativo no intervalo de ano</li>
     * </ul>
     *
     * <p>{@code search} e {@code brand} chegam com {@code % _ \\} já escapados (ver RankingService#escapeLike).
     *
     * <p>Cidade e ano são avaliados no mesmo EXISTS: o anúncio que casa a cidade precisa casar o ano.
     * As métricas retornadas continuam sendo as agregadas da UF.
     *
     * <p>Quando um parâmetro é {@code null}, o predicado correspondente é ignorado.
     */
    @Query("""
            SELECT m
              FROM ModelMarketMetric m
             WHERE m.id.location = :location
               AND (CAST(:search AS string) IS NULL OR UPPER(m.id.normalizedModel) LIKE CONCAT('%', UPPER(CAST(:search AS string)), '%') ESCAPE '\\')
               AND (:minDays IS NULL OR (CASE WHEN :weekly = true THEN m.averageDaysOnLot7d ELSE m.averageDaysOnLot30d END) >= :minDays)
               AND (:maxDays IS NULL OR (CASE WHEN :weekly = true THEN m.averageDaysOnLot7d ELSE m.averageDaysOnLot30d END) <= :maxDays)
               AND (:minSales IS NULL OR (CASE WHEN :weekly = true THEN m.soldLast7Days ELSE m.soldLast30Days END) >= :minSales)
               AND (:minPrice IS NULL OR m.avgPrice >= :minPrice)
               AND (:maxPrice IS NULL OR m.avgPrice <= :maxPrice)
               AND (CAST(:brand AS string) IS NULL OR m.id.normalizedModel LIKE CONCAT(CAST(:brand AS string), ' %') ESCAPE '\\')
               AND ((CAST(:city AS string) IS NULL AND :minYear IS NULL AND :maxYear IS NULL) OR EXISTS (
                       SELECT 1 FROM Listing l
                        WHERE l.normalizedModel = m.id.normalizedModel
                          AND l.location = m.id.location
                          AND (CAST(:city AS string) IS NULL OR l.city = :city)
                          AND (:minYear IS NULL OR l.vehicleYear >= :minYear)
                          AND (:maxYear IS NULL OR l.vehicleYear <= :maxYear)
                          AND l.status = com.girorapido.api.ranking.entity.ListingStatus.ACTIVE
                          AND l.ghost = false
                   ))
            """)
    Page<ModelMarketMetric> findByFilters(
            @Param("location") String location,
            @Param("weekly") boolean weekly,
            @Param("city") String city,
            @Param("search") String search,
            @Param("minDays") java.math.BigDecimal minDays,
            @Param("maxDays") java.math.BigDecimal maxDays,
            @Param("minSales") Integer minSales,
            @Param("minPrice") java.math.BigDecimal minPrice,
            @Param("maxPrice") java.math.BigDecimal maxPrice,
            @Param("brand") String brand,
            @Param("minYear") Integer minYear,
            @Param("maxYear") Integer maxYear,
            Pageable pageable
    );

    /**
     * Marcas do catálogo {@code vehicle_models} que possuem métricas na UF informada.
     * Usado pelo endpoint {@code GET /ranking/brands?region=SP}.
     */
    @Query(value = """
            SELECT DISTINCT v.brand
              FROM vehicle_models v
              JOIN model_market_metrics m ON m.normalized_model = v.normalized
             WHERE m.location = :location
             ORDER BY v.brand
            """, nativeQuery = true)
    java.util.List<String> findBrandsByLocation(@Param("location") String location);
}