package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@Embeddable
@NoArgsConstructor
@EqualsAndHashCode
public class ModelMarketMetricId implements Serializable {

    @Column(name = "normalized_model", nullable = false)
    private String normalizedModel;

    @Column(name = "location", nullable = false)
    private String location;

    public ModelMarketMetricId(String normalizedModel, String location) {
        this.normalizedModel = normalizedModel;
        this.location = location;
    }

    public String getNormalizedModel() {
        return normalizedModel;
    }

    public String getLocation() {
        return location;
    }
}