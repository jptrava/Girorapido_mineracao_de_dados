package com.girorapido.api.ranking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import org.hibernate.annotations.Immutable;

import java.time.Instant;

/** Modelo + ano entre os mais vendidos da UF na semana, escrito pelo worker. */
@Entity
@Immutable
@Table(name = "private_targets")
public class PrivateTarget {

    @EmbeddedId
    private PrivateTargetId id;

    @Column(nullable = false)
    private Integer rank;

    @Column(name = "selected_at", nullable = false)
    private Instant selectedAt;

    protected PrivateTarget() {
    }

    public PrivateTargetId getId() {
        return id;
    }

    public Integer getRank() {
        return rank;
    }

    public Instant getSelectedAt() {
        return selectedAt;
    }
}
