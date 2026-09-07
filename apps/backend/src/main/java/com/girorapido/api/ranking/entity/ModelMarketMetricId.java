package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.io.Serializable;

@Embeddable
public class ModelMarketMetricId implements Serializable {

    @Column(name = "normalized_model", nullable = false)
    private String normalizedModel;

    @Column(name = "location", nullable = false)
    private String location;

    protected ModelMarketMetricId() {
    }

    public String getNormalizedModel() {
        return normalizedModel;
    }

    public String getLocation() {
        return location;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ModelMarketMetricId)) return false;

        ModelMarketMetricId that = (ModelMarketMetricId) o;

        return normalizedModel.equals(that.normalizedModel) && location.equals(that.location);
    }

    @Override
    public int hashCode() {
        return 31 * normalizedModel.hashCode() + location.hashCode();
    }
}