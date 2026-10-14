package com.girorapido.api.billing.repository;

import com.girorapido.api.billing.entity.PendingSignup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface PendingSignupRepository extends JpaRepository<PendingSignup, UUID> {
    Optional<PendingSignup> findByEmail(String email);

    long deleteByCreatedAtBefore(Instant limit);
}
