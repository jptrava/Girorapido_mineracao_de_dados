package com.girorapido.api.billing.entity;

import jakarta.persistence.*;

import java.time.Instant;

@Entity
@Table(name = "stripe_events")
public class StripeEvent {

    @Id
    @Column(name = "event_id", length = 255)
    private String eventId;

    @Column(name = "processed_at", nullable = false)
    private Instant processedAt = Instant.now();

    protected StripeEvent() {}

    public StripeEvent(String eventId) {
        this.eventId = eventId;
    }
}
