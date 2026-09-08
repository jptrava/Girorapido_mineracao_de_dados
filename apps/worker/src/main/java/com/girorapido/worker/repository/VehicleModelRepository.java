package com.girorapido.worker.repository;

import com.girorapido.worker.entity.VehicleModel;
import org.springframework.data.jpa.repository.JpaRepository;

/**
 * Repositório de leitura do catálogo de modelos de veículos.
 *
 * <p>Usado exclusivamente pelo {@link com.girorapido.worker.processing.normalization.VehicleNormalizer}
 * no startup para carregar o catálogo em memória.
 */
public interface VehicleModelRepository extends JpaRepository<VehicleModel, Integer> {}
