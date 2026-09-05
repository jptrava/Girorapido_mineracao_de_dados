package com.girorapido.worker.entity;

import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@NoArgsConstructor
@EqualsAndHashCode
public class ModelMarketMetricId implements Serializable {
    private String normalizedModel;
    private String location;

    public ModelMarketMetricId(String normalizedModel, String location) {
        this.normalizedModel = normalizedModel;
        this.location = location;
    }
}