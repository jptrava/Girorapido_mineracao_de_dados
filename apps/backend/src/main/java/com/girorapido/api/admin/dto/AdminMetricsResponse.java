package com.girorapido.api.admin.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Métricas do painel: contas (users + subscriptions) e saúde dos dados do ranking (leitura). */
public record AdminMetricsResponse(Accounts accounts, Usage usage, DataHealth data) {

    /** {@code active}: assinatura ativa; {@code paid}/{@code granted}: origem Stripe / criada pelo admin. */
    public record Accounts(long total, long active, long inactive, long standardActive, long ultimateActive,
                           long paid, long granted, long new7d, long new30d) {}

    /**
     * Contas de lojista que usaram o ranking hoje / nos últimos 7 e 30 dias (fuso de São Paulo).
     * {@code idleSubscribers}: assinatura ativa e sem acesso há 14 dias ou mais (conta nova conta da criação).
     * {@code activePrevious7d}: contas que usaram na semana anterior (8 a 14 dias atrás), para comparar.
     * {@code daily}: contas que usaram em cada um dos últimos 30 dias, do mais antigo para hoje (dia sem uso = 0).
     */
    public record Usage(long activeToday, long active7d, long active30d, long idleSubscribers,
                        long activePrevious7d, List<DailyUsage> daily) {}

    public record DailyUsage(LocalDate day, long users) {}

    public record DataHealth(long activeListings, long ghostListings, long rankedModels,
                             Instant lastMetricsUpdate, Instant lastListingSeen) {}
}
