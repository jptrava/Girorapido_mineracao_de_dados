package com.girorapido.api.billing.service;

import com.girorapido.api.billing.repository.PendingSignupRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;

/** Apaga cadastros pendentes cuja Checkout Session do Stripe já expirou (nunca pagaram). */
@Component
public class PendingSignupCleanupJob {

    private static final Logger log = LoggerFactory.getLogger(PendingSignupCleanupJob.class);

    /** A sessão do Stripe expira em 24 h; o dobro dá folga para um webhook atrasado. */
    static final Duration PENDING_TTL = Duration.ofDays(2);

    private final PendingSignupRepository pendingRepository;

    public PendingSignupCleanupJob(PendingSignupRepository pendingRepository) {
        this.pendingRepository = pendingRepository;
    }

    @Scheduled(cron = "${app.billing.pending-cleanup-cron:0 0 4 * * *}")
    @Transactional
    public void run() {
        long removed = pendingRepository.deleteByCreatedAtBefore(Instant.now().minus(PENDING_TTL));
        log.info("Limpeza de cadastros pendentes: {} removido(s)", removed);
    }
}
