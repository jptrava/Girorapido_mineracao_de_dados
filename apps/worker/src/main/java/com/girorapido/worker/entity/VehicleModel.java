package com.girorapido.worker.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.Immutable;

import java.time.Instant;

/**
 * Catálogo de modelos de referência usados pelo {@link com.girorapido.worker.processing.normalization.VehicleNormalizer}.
 *
 * <p>Catálogo aberto: cresce com a ingestão de provedores estruturados (docs/dados.md, seção 2.7).
 * A escrita é feita por {@code INSERT ... ON CONFLICT DO NOTHING} nativo, por isso a entidade
 * continua {@code @Immutable} (só leitura via JPA).
 *
 * <p>A coluna {@code normalized} é gerada pelo banco como {@code brand || ' ' || model}
 * e nunca deve ser escrita pela aplicação.
 */
@Immutable
@Entity
@Table(name = "vehicle_models")
public class VehicleModel {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    /** Marca do veículo, ex: {@code "VOLKSWAGEN"} */
    @Column(nullable = false, length = 100)
    private String brand;

    /** Nome do modelo, ex: {@code "GOL"} */
    @Column(nullable = false, length = 255)
    private String model;

    /**
     * Forma canônica usada como resultado da normalização, ex: {@code "VOLKSWAGEN GOL"}.
     * Coluna GENERATED ALWAYS no Postgres — nunca escrita pela aplicação.
     */
    @Column(nullable = false, length = 255, insertable = false, updatable = false)
    private String normalized;

    /** Quando o modelo entrou no catálogo (preenchido pelo banco). */
    @Column(name = "created_at", nullable = false, insertable = false, updatable = false)
    private Instant createdAt;

    protected VehicleModel() {}

    public Integer getId()        { return id; }
    public String getBrand()      { return brand; }
    public String getModel()      { return model; }
    public String getNormalized() { return normalized; }
    public Instant getCreatedAt() { return createdAt; }
}

