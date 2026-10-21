package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

import java.io.Serializable;

/** Chave da linha do read model: modelo + ano + UF + cidade ('' = UF inteira) + período (7 ou 30). */
@Embeddable
@NoArgsConstructor
@EqualsAndHashCode
public class ModelMarketMetricId implements Serializable {

    @Column(name = "normalized_model", nullable = false)
    private String normalizedModel;

    @Column(name = "vehicle_year", nullable = false)
    private Integer vehicleYear;

    @Column(name = "state", nullable = false, length = 2)
    private String state;

    @Column(name = "city", nullable = false)
    private String city;

    @Column(name = "period_days", nullable = false)
    private Short periodDays;

    public ModelMarketMetricId(String normalizedModel, Integer vehicleYear, String state, String city, Short periodDays) {
        this.normalizedModel = normalizedModel;
        this.vehicleYear = vehicleYear;
        this.state = state;
        this.city = city;
        this.periodDays = periodDays;
    }

    public String getNormalizedModel() {
        return normalizedModel;
    }

    public Integer getVehicleYear() {
        return vehicleYear;
    }

    public String getState() {
        return state;
    }

    public String getCity() {
        return city;
    }

    public Short getPeriodDays() {
        return periodDays;
    }
}
