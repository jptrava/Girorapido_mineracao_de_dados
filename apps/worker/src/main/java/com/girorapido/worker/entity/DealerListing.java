package com.girorapido.worker.entity;

import com.girorapido.worker.dto.RawListingPayload;
import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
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

    @Column(name = "normalized_model", nullable = false, length = 255)
    private String normalizedModel;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    @Column(nullable = false, length = 255)
    private String location;

    @Column(length = 100)
    private String city;

    @Column(name = "raw_model", length = 255)
    private String rawModel;

    @Column(length = 255)
    private String version;

    @Column(length = 30)
    private String transmission;

    @Column(length = 255)
    private String store;

    @Column
    private Integer mileage;

    @Column(name = "vehicle_year")
    private Integer vehicleYear;

    @Column(name = "original_url", columnDefinition = "TEXT")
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
    private boolean isGhost;

    protected DealerListing() {
    }

    public static DealerListing create(RawListingPayload payload, String normalizedModel,
                                       String rawModel, Instant seenAt) {
        DealerListing listing = new DealerListing();

        listing.externalId = payload.externalId();
        listing.portal = payload.portal();
        listing.normalizedModel = normalizedModel;
        listing.rawModel = rawModel;
        listing.price = payload.price();
        listing.location = payload.location();
        listing.city = payload.city();
        listing.version = payload.version();
        listing.transmission = payload.transmission();
        listing.store = payload.store();
        listing.mileage = payload.mileage();
        listing.vehicleYear = payload.vehicleYear();
        listing.originalUrl = payload.originalUrl();
        // Se o portal expôs a data real de publicação do anúncio, usa-a como início do
        // pátio (mais preciso). Sem ela, cai no fallback: início do pátio = 1ª vez visto.
        listing.firstSeenAt = payload.publishedAt() != null ? payload.publishedAt() : seenAt;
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
                                       BigDecimal price, String location, Instant seenAt) {
        RawListingPayload payload = new RawListingPayload(
                externalId, portal, normalizedModel, price, location, seenAt,
                null, null, null, null, null, null, null, null, null
        );
        return create(payload, normalizedModel, null, seenAt);
    }

    public void updateFrom(RawListingPayload payload, String normalizedModel,
                           String rawModel, Instant seenAt) {
        this.normalizedModel = normalizedModel;
        this.price = payload.price();
        this.location = payload.location();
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
        // TODO: No futuro, registrar a evolução de preço do anúncio em uma tabela própria (ex.: listing_price_history).
        // Por enquanto, mantemos somente o preço atual em listings.
    }

    public void markSold(Instant soldAt) {
        this.status = ListingStatus.SOLD;
        this.soldAt = soldAt;
    }

    public void markGhost() {
        this.isGhost = true;
    }

    public UUID getId()               { return id; }
    public String getExternalId()     { return externalId; }
    public String getPortal()         { return portal; }
    public String getNormalizedModel(){ return normalizedModel; }
    public String getRawModel()       { return rawModel; }
    public BigDecimal getPrice()      { return price; }
    public String getLocation()       { return location; }
    public String getCity()           { return city; }
    public String getVersion()        { return version; }
    public String getTransmission()   { return transmission; }
    public String getStore()          { return store; }
    public Integer getMileage()       { return mileage; }
    public Integer getVehicleYear()   { return vehicleYear; }
    public String getOriginalUrl()    { return originalUrl; }
    public Instant getFirstSeenAt()   { return firstSeenAt; }
    public Instant getLastSeenAt()    { return lastSeenAt; }
    public ListingStatus getStatus()  { return status; }
    public Instant getSoldAt()        { return soldAt; }
    public boolean isGhost()          { return isGhost; }
}