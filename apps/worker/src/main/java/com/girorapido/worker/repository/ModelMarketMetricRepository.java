package com.girorapido.worker.repository;

import com.girorapido.worker.entity.ModelMarketMetric;
import com.girorapido.worker.entity.ModelMarketMetricId;
import org.springframework.data.jpa.repository.JpaRepository;

/** Leitura do read model (a escrita é o SQL do {@link com.girorapido.worker.metrics.GiroEngineJob}). */
public interface ModelMarketMetricRepository extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {
}
