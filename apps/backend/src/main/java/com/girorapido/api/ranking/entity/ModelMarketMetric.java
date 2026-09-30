package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Immutable
@Table(name = "model_market_metrics")
public class ModelMarketMetric {

    @EmbeddedId
    private ModelMarketMetricId id;

    @Column(name = "average_days_on_lot_7d")
    private BigDecimal averageDaysOnLot7d;

    @Column(name = "average_days_on_lot_30d")
    private BigDecimal averageDaysOnLot30d;

    @Column(name = "active_listings_count", nullable = false)
    private Integer activeListingsCount;

    @Column(name = "sold_last_7_days", nullable = false)
    private Integer soldLast7Days;

    @Column(name = "sold_last_30_days", nullable = false)
    private Integer soldLast30Days;

    @Column(name = "ranking_score_7d")
    private BigDecimal rankingScore7d;

    @Column(name = "ranking_score_30d")
    private BigDecimal rankingScore30d;

    @Column(name = "avg_price", precision = 12, scale = 2)
    private BigDecimal avgPrice;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected ModelMarketMetric() {
    }

    public ModelMarketMetricId getId() {
        return id;
    }

    public BigDecimal getAverageDaysOnLot7d() {
        return averageDaysOnLot7d;
    }

    public BigDecimal getAverageDaysOnLot30d() {
        return averageDaysOnLot30d;
    }

    public Integer getActiveListingsCount() {
        return activeListingsCount;
    }

    public Integer getSoldLast7Days() {
        return soldLast7Days;
    }

    public Integer getSoldLast30Days() {
        return soldLast30Days;
    }

    public BigDecimal getRankingScore7d() {
        return rankingScore7d;
    }

    public BigDecimal getRankingScore30d() {
        return rankingScore30d;
    }

    public BigDecimal getAvgPrice() {
        return avgPrice;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}