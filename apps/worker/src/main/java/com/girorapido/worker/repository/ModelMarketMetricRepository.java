package com.girorapido.worker.repository;

import com.girorapido.worker.entity.ModelMarketMetric;
import com.girorapido.worker.entity.ModelMarketMetricId;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ModelMarketMetricRepository extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {

}
