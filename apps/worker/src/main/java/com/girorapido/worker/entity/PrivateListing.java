package com.girorapido.worker.entity;

import com.girorapido.worker.ingestion.CanonicalListing;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/** Anúncio de particular da OLX. Tabela própria: nunca entra no cálculo de giro. */
@Entity
@Table(name = "private_listings")
public class PrivateListing {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "external_id", nullable = false, length = 100, unique = true)
    private String externalId;

    @Column(nullable = false, length = 100)
    private String brand;

    @Column(name = "normalized_model", nullable = false, length = 255)
    private String normalizedModel;

    @Column(name = "vehicle_year", nullable = false)
    private Integer vehicleYear;

    @Column(length = 255)
    private String version;

    @Column(length = 20)
    private String engine;

    @Column(length = 30)
    private String transmission;

    @Column(nullable = false, length = 2)
    private String state;

    @Column(length = 100)
    private String city;

    @Column(length = 100)
    private String neighborhood;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    @Column(name = "old_price", precision = 12, scale = 2)
    private BigDecimal oldPrice;

    @Column
    private Integer mileage;

    @Column(name = "original_url", nullable = false, columnDefinition = "TEXT")
    private String originalUrl;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "first_seen_at", nullable = false)
    private Instant firstSeenAt;

    @Column(name = "last_seen_at", nullable = false)
    private Instant lastSeenAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PrivateListingStatus status;

    @Column(name = "removed_at")
    private Instant removedAt;

    /** Mediana de preço das vendas do grupo; null até o cálculo do preço de referência. */
    @Column(name = "reference_price", precision = 12, scale = 2)
    private BigDecimal referencePrice;

    @Column(name = "reference_count")
    private Integer referenceCount;

    @Column(name = "reference_mileage")
    private Integer referenceMileage;

    @Column(name = "image_url")
    private String imageUrl;

    /** Campos extras da OLX (color, ddd, hasAuction...). Nunca nome ou telefone. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> attributes = new HashMap<>();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected PrivateListing() {
    }

    /** Chaves de {@link CanonicalListing#attributes()} que viram coluna (as demais ficam no JSONB). */
    public static final String ATTR_NEIGHBORHOOD = "neighborhood";
    public static final String ATTR_OLD_PRICE = "oldPrice";
    public static final String ATTR_IMAGE_URL = "imageUrl";

    /** Anúncio novo, visto pela primeira vez em {@code observedAt}. */
    public static PrivateListing create(String externalId, String brand, String normalizedModel,
                                        CanonicalListing canonical, Instant observedAt) {
        PrivateListing listing = new PrivateListing();
        listing.externalId = externalId;
        listing.brand = brand;
        listing.normalizedModel = normalizedModel;
        listing.firstSeenAt = observedAt;
        listing.lastSeenAt = observedAt;
        listing.status = PrivateListingStatus.ACTIVE;
        listing.publishedAt = canonical.publishedAt();
        listing.apply(canonical);
        listing.updatedAt = observedAt;
        return listing;
    }

    /** Evento mais antigo que a última observação: não pode alterar o estado. */
    public boolean isOlderThanLastSeen(Instant observedAt) {
        return observedAt.isBefore(lastSeenAt);
    }

    /** Busca viu o anúncio de novo: atualiza preço e dados, e reativa se estava REMOVED. */
    public void observe(CanonicalListing canonical, Instant observedAt) {
        status = PrivateListingStatus.ACTIVE;
        removedAt = null;
        apply(canonical);
        if (publishedAt == null) {
            publishedAt = canonical.publishedAt();
        }
        lastSeenAt = observedAt;
        updatedAt = observedAt;
    }

    /** Verificador confirmou que o anúncio continua no ar. */
    public void confirmAlive(Instant observedAt) {
        status = PrivateListingStatus.ACTIVE;
        removedAt = null;
        lastSeenAt = observedAt;
        updatedAt = observedAt;
    }

    /** Verificador não achou mais o anúncio. Idempotente. */
    public void markRemoved(Instant observedAt) {
        if (status == PrivateListingStatus.REMOVED) {
            return;
        }
        status = PrivateListingStatus.REMOVED;
        removedAt = observedAt;
        updatedAt = observedAt;
    }

    /** Copia os campos do anúncio; opcionais ausentes não apagam dado existente. */
    private void apply(CanonicalListing c) {
        vehicleYear = c.vehicleYear();
        state = c.state();
        price = c.price();
        originalUrl = c.originalUrl();
        if (c.version() != null)      version = c.version();
        if (c.engine() != null)       engine = c.engine();
        if (c.transmission() != null) transmission = c.transmission();
        if (c.city() != null)         city = c.city();
        if (c.mileage() != null)      mileage = c.mileage();

        Map<String, Object> extras = new HashMap<>(c.attributes() == null ? Map.of() : c.attributes());
        if (extras.get(ATTR_NEIGHBORHOOD) instanceof String s) neighborhood = s;
        if (extras.get(ATTR_IMAGE_URL) instanceof String s)    imageUrl = s;
        oldPrice = extras.get(ATTR_OLD_PRICE) instanceof BigDecimal d ? d : null;
        extras.keySet().removeAll(java.util.Set.of(ATTR_NEIGHBORHOOD, ATTR_OLD_PRICE, ATTR_IMAGE_URL));

        Map<String, Object> merged = new HashMap<>(attributes);
        merged.putAll(extras);
        attributes = merged;
    }

    public UUID getId()                        { return id; }
    public String getExternalId()              { return externalId; }
    public String getBrand()                   { return brand; }
    public String getNormalizedModel()         { return normalizedModel; }
    public Integer getVehicleYear()            { return vehicleYear; }
    public String getVersion()                 { return version; }
    public String getEngine()                  { return engine; }
    public String getTransmission()            { return transmission; }
    public String getState()                   { return state; }
    public String getCity()                    { return city; }
    public String getNeighborhood()            { return neighborhood; }
    public BigDecimal getPrice()               { return price; }
    public BigDecimal getOldPrice()            { return oldPrice; }
    public Integer getMileage()                { return mileage; }
    public String getOriginalUrl()             { return originalUrl; }
    public Instant getPublishedAt()            { return publishedAt; }
    public Instant getFirstSeenAt()            { return firstSeenAt; }
    public Instant getLastSeenAt()             { return lastSeenAt; }
    public PrivateListingStatus getStatus()    { return status; }
    public Instant getRemovedAt()              { return removedAt; }
    public BigDecimal getReferencePrice()      { return referencePrice; }
    public Integer getReferenceCount()         { return referenceCount; }
    public Integer getReferenceMileage()       { return referenceMileage; }
    public String getImageUrl()                { return imageUrl; }
    public Map<String, Object> getAttributes() { return attributes; }
    public Instant getUpdatedAt()              { return updatedAt; }
}
