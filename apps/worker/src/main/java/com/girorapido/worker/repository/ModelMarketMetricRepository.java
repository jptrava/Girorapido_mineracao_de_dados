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
            average_days_on_lot,
            active_listings_count,
            sold_last_7_days,
            sold_last_30_days,
            ranking_score,
            sample_size,
            avg_price,
            updated_at
        )
        VALUES (
            :normalizedModel,
            :location,
            :averageDaysOnLot,
            :activeListingsCount,
            :soldLast7Days,
            :soldLast30Days,
            :rankingScore,
            :sampleSize,
            :avgPrice,
            :updatedAt
        )
        ON CONFLICT (normalized_model, location)
        DO UPDATE SET
            average_days_on_lot = EXCLUDED.average_days_on_lot,
            active_listings_count = EXCLUDED.active_listings_count,
            sold_last_7_days = EXCLUDED.sold_last_7_days,
            sold_last_30_days = EXCLUDED.sold_last_30_days,
            ranking_score = EXCLUDED.ranking_score,
            sample_size = EXCLUDED.sample_size,
            avg_price = EXCLUDED.avg_price,
            updated_at = EXCLUDED.updated_at
        """, nativeQuery = true)
    void upsert(
            @Param("normalizedModel") String normalizedModel,
            @Param("location") String location,
            @Param("averageDaysOnLot") BigDecimal averageDaysOnLot,
            @Param("activeListingsCount") Integer activeListingsCount,
            @Param("soldLast7Days") Integer soldLast7Days,
            @Param("soldLast30Days") Integer soldLast30Days,
            @Param("rankingScore") BigDecimal rankingScore,
            @Param("sampleSize") Integer sampleSize,
            @Param("avgPrice") BigDecimal avgPrice,
            @Param("updatedAt") Instant updatedAt
    );
}
