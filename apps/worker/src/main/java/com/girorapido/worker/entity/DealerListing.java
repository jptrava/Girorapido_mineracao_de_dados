package com.girorapido.worker.entity;

import com.girorapido.worker.dto.RawListingPayload;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name="listings", uniqueConstraints= { @UniqueConstraint(columnNames = {"portal", "external_id"})})
public class DealerListing {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "external_id", nullable = false, length = 100)
    private String externalId;

    @Column(nullable = false, length = 50)
    private String portal;

    /** Marca canônica do catálogo; null se não classificado. */
    @Column(length = 100)
    private String brand;

    /** Modelo canônico do catálogo; null se não classificado. */
    @Column(length = 255)
    private String model;

    @Column(name = "normalized_model", nullable = false, length = 255)
    private String normalizedModel;

    @Column(name = "raw_model", length = 255)
    private String rawModel;

    @Column(name = "vehicle_year")
    private Integer vehicleYear;

    @Column(length = 255)
    private String version;

    /** Cilindrada extraída da versão (ex: "1.0") ou "ELETRICO"; null se desconhecida. */
    @Column(length = 20)
    private String engine;

    @Column(length = 30)
    private String transmission;

    /** UF do anunciante (ex: "SP"). */
    @Column(nullable = false, length = 2)
    private String state;

    @Column(length = 100)
    private String city;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    @Column
    private Integer mileage;

    @Column(length = 255)
    private String store;

    @Column(name = "original_url", columnDefinition = "TEXT")
    private String originalUrl;

    /** Data de publicação informada pelo portal; pode faltar. */
    @Column(name = "published_at")
    private Instant publishedAt;

    /** Primeira vez que o anúncio foi coletado. Início do pátio = COALESCE(publishedAt, firstSeenAt). */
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
    private boolean isGhost;

    /** Campos extras do provedor (fipePercent, color, bodyType...). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> attributes = new HashMap<>();

    protected DealerListing() {
    }

    // ponytail: create/updateFrom ainda leem o payload antigo; a ingestão é reescrita na Parte 2 de docs/dados.md.
    public static DealerListing create(RawListingPayload payload, String normalizedModel,
                                       String rawModel, Instant seenAt) {
        DealerListing listing = new DealerListing();

        listing.externalId = payload.externalId();
        listing.portal = payload.portal();
        listing.normalizedModel = normalizedModel;
        listing.rawModel = rawModel;
        listing.price = payload.price();
        listing.state = payload.location();
        listing.city = payload.city();
        listing.version = payload.version();
        listing.transmission = payload.transmission();
        listing.store = payload.store();
        listing.mileage = payload.mileage();
        listing.vehicleYear = payload.vehicleYear();
        listing.originalUrl = payload.originalUrl();
        listing.publishedAt = payload.publishedAt();
        listing.firstSeenAt = seenAt;
        listing.lastSeenAt = seenAt;
        listing.status = ListingStatus.ACTIVE;
        listing.isGhost = false;

        return listing;
    }

    /**
     * Overload de retrocompatibilidade — campos opcionais ficam null.
     * Usado por testes de integração e código legado que não envia store/mileage/vehicleYear/originalUrl/city.
     */
    public static DealerListing create(String externalId, String portal, String normalizedModel,
                                       BigDecimal price, String state, Instant seenAt) {
        RawListingPayload payload = new RawListingPayload(
                externalId, portal, normalizedModel, price, state, seenAt,
                null, null, null, null, null, null, null, null, null
        );
        return create(payload, normalizedModel, null, seenAt);
    }

    public void updateFrom(RawListingPayload payload, String normalizedModel,
                           String rawModel, Instant seenAt) {
        this.normalizedModel = normalizedModel;
        this.price = payload.price();
        this.state = payload.location();
        this.lastSeenAt = seenAt;

        // Campos opcionais: atualiza apenas se o payload trouxer valor novo.
        // Preserva dado existente quando o scraper não envia o campo.
        if (rawModel != null)              this.rawModel = rawModel;
        if (payload.city() != null)        this.city = payload.city();
        if (payload.version() != null)     this.version = payload.version();
        if (payload.transmission() != null) this.transmission = payload.transmission();
        if (payload.store() != null)       this.store = payload.store();
        if (payload.mileage() != null)     this.mileage = payload.mileage();
        if (payload.vehicleYear() != null) this.vehicleYear = payload.vehicleYear();
        if (payload.originalUrl() != null) this.originalUrl = payload.originalUrl();
        if (this.publishedAt == null && payload.publishedAt() != null) this.publishedAt = payload.publishedAt();
    }

    public void markSold(Instant soldAt) {
        this.status = ListingStatus.SOLD;
        this.soldAt = soldAt;
    }

    public void markGhost() {
        this.isGhost = true;
    }

    public UUID getId()                       { return id; }
    public String getExternalId()             { return externalId; }
    public String getPortal()                 { return portal; }
    public String getBrand()                  { return brand; }
    public String getModel()                  { return model; }
    public String getNormalizedModel()        { return normalizedModel; }
    public String getRawModel()               { return rawModel; }
    public Integer getVehicleYear()           { return vehicleYear; }
    public String getVersion()                { return version; }
    public String getEngine()                 { return engine; }
    public String getTransmission()           { return transmission; }
    public String getState()                  { return state; }
    public String getCity()                   { return city; }
    public BigDecimal getPrice()              { return price; }
    public Integer getMileage()               { return mileage; }
    public String getStore()                  { return store; }
    public String getOriginalUrl()            { return originalUrl; }
    public Instant getPublishedAt()           { return publishedAt; }
    public Instant getFirstSeenAt()           { return firstSeenAt; }
    public Instant getLastSeenAt()            { return lastSeenAt; }
    public ListingStatus getStatus()          { return status; }
    public Instant getSoldAt()                { return soldAt; }
    public boolean isGhost()                  { return isGhost; }
    public Map<String, Object> getAttributes() { return attributes; }
}
