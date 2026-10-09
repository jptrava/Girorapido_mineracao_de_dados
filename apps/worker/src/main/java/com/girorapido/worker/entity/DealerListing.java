package com.girorapido.worker.entity;

import com.girorapido.worker.catalog.VehicleCatalogService.ResolvedModel;
import com.girorapido.worker.ingestion.CanonicalListing;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Anúncio de um portal. As transições de status seguem docs/dados.md, seção 2.8:
 * o evento mais recente vence; evento velho não desfaz estado novo.
 */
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

    /** Anúncio novo, visto pela primeira vez em {@code observedAt}. */
    public static DealerListing create(String portal, String externalId, CanonicalListing canonical,
                                       ResolvedModel resolved, Instant observedAt) {
        DealerListing listing = new DealerListing();
        listing.portal = portal;
        listing.externalId = externalId;
        listing.firstSeenAt = observedAt;
        listing.lastSeenAt = observedAt;
        listing.status = ListingStatus.ACTIVE;
        listing.publishedAt = canonical.publishedAt();
        listing.apply(canonical, resolved);
        return listing;
    }

    /** Evento mais antigo que a última observação: não pode alterar o estado (só o backfill da publicação). */
    public boolean isOlderThanLastSeen(Instant observedAt) {
        return observedAt.isBefore(lastSeenAt);
    }

    /** {@code listing.observed} mais recente que a última observação. */
    public void observe(CanonicalListing canonical, ResolvedModel resolved, Instant observedAt) {
        reactivateIfSoldBefore(observedAt);
        isGhost = false;
        apply(canonical, resolved);
        backfillPublishedAt(canonical.publishedAt());
        lastSeenAt = observedAt;
    }

    /** {@code listing.alive}: o checker confirmou que o anúncio continua no ar. */
    public void confirmAlive(Instant observedAt) {
        reactivateIfSoldBefore(observedAt);
        isGhost = false;
        lastSeenAt = observedAt;
    }

    /** {@code listing.removed}: o anúncio saiu do ar. Idempotente. */
    public void markRemoved(Instant observedAt) {
        if (status == ListingStatus.SOLD) {
            return;
        }
        status = ListingStatus.SOLD;
        soldAt = observedAt;
    }

    /** Corrige o início do pátio quando a data de publicação chega depois. Nunca sobrescreve uma data existente. */
    public void backfillPublishedAt(Instant candidate) {
        if (publishedAt == null && candidate != null) {
            publishedAt = candidate;
        }
    }

    /** Voltou a ser visto depois de marcado como vendido: falso positivo do checker ou relistagem. */
    private void reactivateIfSoldBefore(Instant observedAt) {
        if (status == ListingStatus.SOLD && soldAt != null && observedAt.isAfter(soldAt)) {
            status = ListingStatus.ACTIVE;
            soldAt = null;
        }
    }

    /** Copia os campos do anúncio; opcionais ausentes não apagam dado existente. */
    private void apply(CanonicalListing c, ResolvedModel resolved) {
        brand = resolved.brand();
        model = resolved.model();
        normalizedModel = resolved.normalized();
        rawModel = c.rawModel();
        state = c.state();
        price = c.price();
        if (c.vehicleYear() != null)  vehicleYear = c.vehicleYear();
        if (c.version() != null)      version = c.version();
        if (c.engine() != null)       engine = c.engine();
        if (c.transmission() != null) transmission = c.transmission();
        if (c.city() != null)         city = c.city();
        if (c.mileage() != null)      mileage = c.mileage();
        if (c.store() != null)        store = c.store();
        if (c.originalUrl() != null)  originalUrl = c.originalUrl();
        if (c.attributes() != null) {
            Map<String, Object> merged = new HashMap<>(attributes);
            merged.putAll(c.attributes());
            attributes = merged;
        }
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
