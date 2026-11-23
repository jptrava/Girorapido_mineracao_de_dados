package com.girorapido.api.admin.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * Linha da tabela de contas. {@code plan}/{@code status}/{@code source} são null para conta sem assinatura.
 * Uso: {@code lastAccessAt} null = nunca acessou (desde que o registro existe); contagens dos últimos 30 dias.
 */
public record AdminUserRow(UUID id, String email, Instant createdAt, String plan, String status,
                           String source, Instant currentPeriodEnd, boolean active,
                           Instant lastAccessAt, long accesses30d, long activeDays30d) {}
