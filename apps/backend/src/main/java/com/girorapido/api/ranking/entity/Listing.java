package com.girorapido.api.ranking.entity;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "listings")
public class Listing {

    @Id
    private UUID id;

    @Column(name = "external_id", nullable = false, length = 100)
    private String externalId;

    @Column(nullable = false, length = 50)
    private String portal;

    @Column(name = "normalized_model", nullable = false, length = 255)
    private String normalizedModel;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    /** UF do anunciante (ex: "SP"). */
    @Column(nullable = false, length = 2)
    private String state;

    @Column(length = 100)
    private String city;

    /** Marca canônica do catálogo; null se não classificado. */
    @Column(length = 100)
    private String brand;

    /** Modelo canônico do catálogo; null se não classificado. */
    @Column(length = 255)
    private String model;

    @Column(name = "raw_model", length = 255)
    private String rawModel;

    @Column(length = 255)
    private String version;

    /** Cilindrada extraída da versão (ex: "1.0") ou "ELETRICO"; null se desconhecida. */
    @Column(length = 20)
    private String engine;

    /** Data de publicação no portal; pode faltar. Início do pátio = COALESCE(publishedAt, firstSeenAt). */
    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(length = 30)
    private String transmission;

    @Column(length = 255)
    private String store;

    private Integer mileage;

    @Column(name = "vehicle_year")
    private Integer vehicleYear;

    @Column(name = "original_url")
    private String originalUrl;

    @Column(name = "first_seen_at", nullable = false)
    private Instant firstSeenAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ListingStatus status;

    @Column(name = "sold_at")
    private Instant soldAt;

    @Column(name = "is_ghost", nullable = false)
    private boolean ghost;

    protected Listing() {
    }

    public UUID getId() {
        return id;
    }

    public String getExternalId() {
        return externalId;
    }

    public String getPortal() {
        return portal;
    }

    public String getNormalizedModel() {
        return normalizedModel;
    }

    public BigDecimal getPrice() {
        return price;
    }

    public String getState() {
        return state;
    }

    public String getCity() {
        return city;
    }

    public String getBrand() {
        return brand;
    }

    public String getModel() {
        return model;
    }

    public String getRawModel() {
        return rawModel;
    }

    public String getVersion() {
        return version;
    }

    public String getEngine() {
        return engine;
    }

    public Instant getPublishedAt() {
        return publishedAt;
    }

    public String getTransmission() {
        return transmission;
    }

    public String getStore() {
        return store;
    }

    public Integer getMileage() {
        return mileage;
    }

    public Integer getVehicleYear() {
        return vehicleYear;
    }

    public String getOriginalUrl() {
        return originalUrl;
    }

    public Instant getFirstSeenAt() {
        return firstSeenAt;
    }

    public Instant getLastSeenAt() {
        return lastSeenAt;
    }

    public ListingStatus getStatus() {
        return status;
    }

    public Instant getSoldAt() {
        return soldAt;
    }

    public boolean isGhost() {
        return ghost;
    }
}