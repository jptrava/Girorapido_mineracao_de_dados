package com.girorapido.worker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "model_market_metrics")
public class ModelMarketMetric {

    @EmbeddedId
    private ModelMarketMetricId id;

    @Column(name = "average_days_on_lot", precision = 10, scale = 2)
    private BigDecimal averageDaysOnLot;

    @Column(name = "active_listings_count", nullable = false)
    private Integer activeListingsCount;

    @Column(name = "sold_last_7_days", nullable = false)
    private Integer soldLast7Days;

    @Column(name = "sold_last_30_days", nullable = false)
    private Integer soldLast30Days;

    @Column(name = "ranking_score", precision = 12, scale = 4)
    private BigDecimal rankingScore;

    @Column(name = "sample_size")
    private Integer sampleSize;

    @Column(name = "avg_price", precision = 12, scale = 2)
    private BigDecimal avgPrice;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public ModelMarketMetricId getId()        { return id; }
    public BigDecimal getAverageDaysOnLot()   { return averageDaysOnLot; }
    public Integer getActiveListingsCount()   { return activeListingsCount; }
    public Integer getSoldLast7Days()         { return soldLast7Days; }
    public Integer getSoldLast30Days()        { return soldLast30Days; }
    public BigDecimal getRankingScore()       { return rankingScore; }
    public Integer getSampleSize()            { return sampleSize; }
    public BigDecimal getAvgPrice()           { return avgPrice; }
    public Instant getUpdatedAt()             { return updatedAt; }
}