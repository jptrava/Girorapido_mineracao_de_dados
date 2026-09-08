package com.girorapido.worker.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.Immutable;

/**
 * Catálogo de modelos de referência usados pelo {@link com.girorapido.worker.processing.normalization.VehicleNormalizer}.
 *
 * <p>Populado via migration Flyway (V2) com os principais modelos do mercado BR.
 * Leitura somente — nenhum serviço escreve nessa tabela em runtime.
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

    protected VehicleModel() {}

    public Integer getId()       { return id; }
    public String getBrand()     { return brand; }
    public String getModel()     { return model; }
    public String getNormalized(){ return normalized; }
}

