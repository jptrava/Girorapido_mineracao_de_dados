package com.girorapido.worker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.EmbeddedId;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

/** Modelo + ano entre os mais vendidos da UF na semana: o que o scraper busca na OLX. */
@Entity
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

    public PrivateTarget(PrivateTargetId id, Integer rank, Instant selectedAt) {
        this.id = id;
        this.rank = rank;
        this.selectedAt = selectedAt;
    }

    public PrivateTargetId getId()  { return id; }
    public Integer getRank()        { return rank; }
    public Instant getSelectedAt()  { return selectedAt; }
}
