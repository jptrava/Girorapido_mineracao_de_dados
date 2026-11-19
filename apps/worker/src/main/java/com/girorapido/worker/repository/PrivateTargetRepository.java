package com.girorapido.worker.repository;

import com.girorapido.worker.entity.PrivateTarget;
import com.girorapido.worker.entity.PrivateTargetId;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** Top 30 modelo + ano da semana por UF: o que o scraper busca na OLX. */
public interface PrivateTargetRepository extends JpaRepository<PrivateTarget, PrivateTargetId> {

    @Query("SELECT COUNT(t) > 0 FROM PrivateTarget t WHERE t.id.state = :state AND t.id.normalizedModel = :model AND t.id.vehicleYear = :year")
    boolean existsTarget(@Param("state") String state, @Param("model") String model, @Param("year") int year);
}
