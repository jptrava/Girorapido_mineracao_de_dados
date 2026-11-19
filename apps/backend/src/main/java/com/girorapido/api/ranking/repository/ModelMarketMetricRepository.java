package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

/** Leitura do read model {@code model_market_metrics} (escrito pelo worker). */
public interface ModelMarketMetricRepository extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {

    /**
     * Filtros comuns da tabela, do overview e da matriz (docs/dados.md, seção 4.3).
     * Filtro nulo = ignorado. {@code search} chega com {@code % _ \} já escapados.
     */
    String FILTER = """
                 m.id.state = :#{#q.state()}
             AND m.id.city = :#{#q.city()}
             AND m.id.periodDays = :#{#q.periodDays()}
             AND m.id.vehicleYear BETWEEN :#{#q.minYear()} AND :#{#q.maxYear()}
             AND (CAST(:#{#q.search()} AS string) IS NULL
                  OR UPPER(m.id.normalizedModel) LIKE CONCAT('%', UPPER(CAST(:#{#q.search()} AS string)), '%') ESCAPE '\\'
                  OR CONCAT(UPPER(m.id.normalizedModel), ' ', CASE WHEN m.id.vehicleYear = 0 THEN '' ELSE CAST(m.id.vehicleYear AS string) END)
                     LIKE CONCAT('%', UPPER(CAST(:#{#q.search()} AS string)), '%') ESCAPE '\\'
                  OR CONCAT(CASE WHEN m.id.vehicleYear = 0 THEN '' ELSE CAST(m.id.vehicleYear AS string) END, ' ', UPPER(m.id.normalizedModel))
                     LIKE CONCAT('%', UPPER(CAST(:#{#q.search()} AS string)), '%') ESCAPE '\\')
             AND (CAST(:#{#q.brand()} AS string) IS NULL OR m.brand = CAST(:#{#q.brand()} AS string))
             AND (:#{#q.minDays()} IS NULL OR m.medianDaysOnLot >= :#{#q.minDays()})
             AND (:#{#q.maxDays()} IS NULL OR m.medianDaysOnLot <= :#{#q.maxDays()})
             AND (:#{#q.minPrice()} IS NULL OR m.medianPriceActive >= :#{#q.minPrice()})
             AND (:#{#q.maxPrice()} IS NULL OR m.medianPriceActive <= :#{#q.maxPrice()})
             AND (:#{#q.minSales()} IS NULL OR m.soldCount >= :#{#q.minSales()})
            """;

    /** Tabela paginada; a ordenação vem do {@link Pageable}. */
    @Query(value = "SELECT m FROM ModelMarketMetric m WHERE " + FILTER,
           countQuery = "SELECT count(m) FROM ModelMarketMetric m WHERE " + FILTER)
    Page<ModelMarketMetric> findByFilters(@Param("q") MetricQuery q, Pageable pageable);

    /** Pontos da matriz: top por score, só linhas com venda e preço (sem ponto inventado). */
    @Query("SELECT m FROM ModelMarketMetric m WHERE " + FILTER + """
             AND m.soldCount > 0 AND m.medianPriceActive IS NOT NULL
             ORDER BY m.rankingScore DESC, m.id.normalizedModel, m.id.vehicleYear
            """)
    List<ModelMarketMetric> findMatrix(@Param("q") MetricQuery q, Limit limit);

    /** Somatórios para os KPIs do overview (médias ponderadas calculadas no service). */
    @Query("""
            SELECT new com.girorapido.api.ranking.repository.OverviewTotals(
                   count(m), sum(m.activeCount), sum(m.newCount), sum(m.soldCount),
                   sum(m.avgDaysOnLot * m.soldCount), sum(m.avgPriceActive * m.activeCount))
              FROM ModelMarketMetric m
             WHERE """ + FILTER)
    OverviewTotals overviewTotals(@Param("q") MetricQuery q);

    /** Linhas da UF inteira dos modelos informados (giro mostrado nas oportunidades). */
    @Query("""
            SELECT m FROM ModelMarketMetric m
             WHERE m.id.state = :state AND m.id.city = '' AND m.id.periodDays = :periodDays
               AND m.id.normalizedModel IN :models
            """)
    List<ModelMarketMetric> findStateMetrics(@Param("state") String state, @Param("periodDays") short periodDays,
                                             @Param("models") Collection<String> models);

    /** Outros anos do mesmo modelo na mesma UF/cidade/período (comparativo do detalhe). */
    @Query("""
            SELECT m FROM ModelMarketMetric m
             WHERE m.id.normalizedModel = :model AND m.id.state = :state AND m.id.city = :city
               AND m.id.periodDays = :periodDays AND m.id.vehicleYear <> 0
             ORDER BY m.id.vehicleYear
            """)
    List<ModelMarketMetric> findYears(@Param("model") String model, @Param("state") String state,
                                      @Param("city") String city, @Param("periodDays") short periodDays);

    /** Cidades com métricas na UF (só oferece opção que tem dado). */
    @Query("""
            SELECT DISTINCT m.id.city FROM ModelMarketMetric m
             WHERE m.id.state = :state AND m.id.city <> ''
             ORDER BY m.id.city
            """)
    List<String> findCities(@Param("state") String state);

    /** Marcas com métricas na UF. */
    @Query("SELECT DISTINCT m.brand FROM ModelMarketMetric m WHERE m.id.state = :state ORDER BY m.brand")
    List<String> findBrands(@Param("state") String state);
}
