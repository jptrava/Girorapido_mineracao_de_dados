package com.girorapido.worker.entity;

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

    public static DealerListing create(
            String externalId,
            String portal,
            String normalizedModel,
            BigDecimal price,
            String location,
            Instant seenAt
    ) {
        DealerListing listing = new DealerListing();

        listing.externalId = externalId;
        listing.portal = portal;
        listing.normalizedModel = normalizedModel;
        listing.price = price;
        listing.location = location;
        listing.firstSeenAt = seenAt;
        listing.lastSeenAt = seenAt;
        listing.status = ListingStatus.ACTIVE;
        listing.isGhost = false;

        return listing;
    }

    public void markSeen(Instant seenAt) {
        this.lastSeenAt = seenAt;
    }
}