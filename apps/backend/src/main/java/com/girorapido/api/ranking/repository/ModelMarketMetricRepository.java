package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ModelMarketMetricRepository extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {

    List<ModelMarketMetric> findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(String location);
}