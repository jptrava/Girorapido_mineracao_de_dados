package com.girorapido.worker.repository;

import com.girorapido.worker.entity.ListingPriceHistory;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListingPriceHistoryRepository extends JpaRepository<ListingPriceHistory, ListingPriceHistory.Id> {
}
