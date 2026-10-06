package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

import java.math.BigDecimal;
import java.time.Instant;

/** Read model do dashboard, escrito pelo worker (definições em docs/dados.md, seção 1.5). */
@Entity
@Immutable
@Table(name = "model_market_metrics")
public class ModelMarketMetric {

    @EmbeddedId
    private ModelMarketMetricId id;

    @Column(name = "brand", nullable = false)
    private String brand;

    @Column(name = "active_count", nullable = false)
    private Integer activeCount;

    @Column(name = "new_count", nullable = false)
    private Integer newCount;

    @Column(name = "sold_count", nullable = false)
    private Integer soldCount;

    @Column(name = "avg_days_on_lot", precision = 10, scale = 2)
    private BigDecimal avgDaysOnLot;

    @Column(name = "median_days_on_lot", precision = 10, scale = 2)
    private BigDecimal medianDaysOnLot;

    @Column(name = "median_stock_age_days", precision = 10, scale = 2)
    private BigDecimal medianStockAgeDays;

    @Column(name = "avg_price_active", precision = 12, scale = 2)
    private BigDecimal avgPriceActive;

    @Column(name = "median_price_active", precision = 12, scale = 2)
    private BigDecimal medianPriceActive;

    @Column(name = "avg_price_sold", precision = 12, scale = 2)
    private BigDecimal avgPriceSold;

    @Column(name = "median_price_sold", precision = 12, scale = 2)
    private BigDecimal medianPriceSold;

    @Column(name = "ranking_score", nullable = false, precision = 12, scale = 4)
    private BigDecimal rankingScore;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected ModelMarketMetric() {
    }

    public ModelMarketMetricId getId() {
        return id;
    }

    public String getBrand() {
        return brand;
    }

    public Integer getActiveCount() {
        return activeCount;
    }

    public Integer getNewCount() {
        return newCount;
    }

    public Integer getSoldCount() {
        return soldCount;
    }

    public BigDecimal getAvgDaysOnLot() {
        return avgDaysOnLot;
    }

    public BigDecimal getMedianDaysOnLot() {
        return medianDaysOnLot;
    }

    public BigDecimal getMedianStockAgeDays() {
        return medianStockAgeDays;
    }

    public BigDecimal getAvgPriceActive() {
        return avgPriceActive;
    }

    public BigDecimal getMedianPriceActive() {
        return medianPriceActive;
    }

    public BigDecimal getAvgPriceSold() {
        return avgPriceSold;
    }

    public BigDecimal getMedianPriceSold() {
        return medianPriceSold;
    }

    public BigDecimal getRankingScore() {
        return rankingScore;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
