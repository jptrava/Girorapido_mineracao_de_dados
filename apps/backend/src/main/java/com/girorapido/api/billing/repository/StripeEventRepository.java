package com.girorapido.api.billing.repository;

import com.girorapido.api.billing.entity.StripeEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StripeEventRepository extends JpaRepository<StripeEvent, String> {
}
