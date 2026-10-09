package com.girorapido.worker.entity;

import jakarta.persistence.*;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Histórico de preço: 1 linha na criação do anúncio + 1 a cada mudança de preço. */
@Entity
@Table(name = "listing_price_history")
public class ListingPriceHistory {

    @EmbeddedId
    private Id id;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal price;

    protected ListingPriceHistory() {
    }

    public ListingPriceHistory(UUID listingId, BigDecimal price, Instant observedAt) {
        this.id = new Id(listingId, observedAt);
        this.price = price;
    }

    public UUID getListingId()     { return id.listingId; }
    public Instant getObservedAt() { return id.observedAt; }
    public BigDecimal getPrice()   { return price; }

    @Embeddable
    @NoArgsConstructor
    @EqualsAndHashCode
    public static class Id implements Serializable {

        @Column(name = "listing_id", nullable = false)
        private UUID listingId;

        @Column(name = "observed_at", nullable = false)
        private Instant observedAt;

        public Id(UUID listingId, Instant observedAt) {
            this.listingId = listingId;
            this.observedAt = observedAt;
        }
    }
}
