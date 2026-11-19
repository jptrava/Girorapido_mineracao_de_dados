package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Chave do alvo da semana: UF + modelo + ano. */
@Embeddable
@NoArgsConstructor
@EqualsAndHashCode
public class PrivateTargetId implements Serializable {

    @Column(nullable = false, length = 2)
    private String state;

    @Column(name = "normalized_model", nullable = false, length = 255)
    private String normalizedModel;

    @Column(name = "vehicle_year", nullable = false)
    private Integer vehicleYear;

    public PrivateTargetId(String state, String normalizedModel, Integer vehicleYear) {
        this.state = state;
        this.normalizedModel = normalizedModel;
        this.vehicleYear = vehicleYear;
    }

    public String getState() {
        return state;
    }

    public String getNormalizedModel() {
        return normalizedModel;
    }

    public Integer getVehicleYear() {
        return vehicleYear;
    }
}
