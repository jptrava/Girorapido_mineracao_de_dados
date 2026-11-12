package com.girorapido.api.admin.dto;

import java.time.Instant;

/** Métricas do painel: contas (users + subscriptions) e saúde dos dados do ranking (leitura). */
public record AdminMetricsResponse(Accounts accounts, DataHealth data) {

    /** {@code active}: assinatura ativa; {@code paid}/{@code granted}: origem Stripe / criada pelo admin. */
    public record Accounts(long total, long active, long inactive, long standardActive, long ultimateActive,
                           long paid, long granted, long new7d, long new30d) {}

    public record DataHealth(long activeListings, long ghostListings, long rankedModels,
                             Instant lastMetricsUpdate, Instant lastListingSeen) {}
}
