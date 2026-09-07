package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ModelMarketMetricRepository
        extends JpaRepository<ModelMarketMetric, ModelMarketMetricId> {

    Page<ModelMarketMetric>
    findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
            String location,
            Pageable pageable
    );
}