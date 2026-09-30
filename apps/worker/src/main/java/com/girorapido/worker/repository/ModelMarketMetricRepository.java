package com.girorapido.worker.repository;

import com.girorapido.worker.entity.ModelMarketMetric;
import com.girorapido.worker.entity.ModelMarketMetricId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;

public interface ModelMarketMetricRepository extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {
    @Modifying
    @Query(value = """
        INSERT INTO model_market_metrics (
            normalized_model,
            location,
            average_days_on_lot_7d,
            average_days_on_lot_30d,
            active_listings_count,
            sold_last_7_days,
            sold_last_30_days,
            ranking_score_7d,
            ranking_score_30d,
            avg_price,
            updated_at
        )
        VALUES (
            :normalizedModel,
            :location,
            :averageDaysOnLot7d,
            :averageDaysOnLot30d,
            :activeListingsCount,
            :soldLast7Days,
            :soldLast30Days,
            :rankingScore7d,
            :rankingScore30d,
            :avgPrice,
            :updatedAt
        )
        ON CONFLICT (normalized_model, location)
        DO UPDATE SET
            average_days_on_lot_7d = EXCLUDED.average_days_on_lot_7d,
            average_days_on_lot_30d = EXCLUDED.average_days_on_lot_30d,
            active_listings_count = EXCLUDED.active_listings_count,
            sold_last_7_days = EXCLUDED.sold_last_7_days,
            sold_last_30_days = EXCLUDED.sold_last_30_days,
            ranking_score_7d = EXCLUDED.ranking_score_7d,
            ranking_score_30d = EXCLUDED.ranking_score_30d,
            avg_price = EXCLUDED.avg_price,
            updated_at = EXCLUDED.updated_at
        """, nativeQuery = true)
    void upsert(
            @Param("normalizedModel") String normalizedModel,
            @Param("location") String location,
            @Param("averageDaysOnLot7d") BigDecimal averageDaysOnLot7d,
            @Param("averageDaysOnLot30d") BigDecimal averageDaysOnLot30d,
            @Param("activeListingsCount") Integer activeListingsCount,
            @Param("soldLast7Days") Integer soldLast7Days,
            @Param("soldLast30Days") Integer soldLast30Days,
            @Param("rankingScore7d") BigDecimal rankingScore7d,
            @Param("rankingScore30d") BigDecimal rankingScore30d,
            @Param("avgPrice") BigDecimal avgPrice,
            @Param("updatedAt") Instant updatedAt
    );

    /** Remove métricas que a rodada atual não recalculou (modelo sem anúncio ativo nem venda em 30d). */
    @Modifying
    @Query(value = "DELETE FROM model_market_metrics WHERE updated_at < :updatedAt", nativeQuery = true)
    int deleteNotUpdatedSince(@Param("updatedAt") Instant updatedAt);
}
