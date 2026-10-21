package com.girorapido.worker.repository;

import com.girorapido.worker.entity.VehicleModel;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Catálogo aberto de modelos, usado pelo {@link com.girorapido.worker.catalog.VehicleCatalogService}. */
public interface VehicleModelRepository extends JpaRepository<VehicleModel, Integer> {

    /** Insere o modelo se ainda não existir (idempotente entre instâncias). */
    @Modifying
    @Query(value = "INSERT INTO vehicle_models (brand, model) VALUES (:brand, :model) ON CONFLICT DO NOTHING",
           nativeQuery = true)
    int insertIfAbsent(@Param("brand") String brand, @Param("model") String model);
}
