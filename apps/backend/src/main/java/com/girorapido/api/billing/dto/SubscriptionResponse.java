package com.girorapido.api.billing.dto;

import java.time.Instant;

/**
 * {@code status} é o do Stripe (null = nunca assinou); {@code canResubscribe}: precisa de nova Checkout;
 * {@code currentPeriodEnd}: fim do período já pago (null se desconhecido); {@code plan}: STANDARD/ULTIMATE
 * (null = sem assinatura); {@code opportunities}: a conta pode usar a aba Oportunidades (ULTIMATE ativo ou ADMIN).
 */
public record SubscriptionResponse(String status, boolean canResubscribe, Instant currentPeriodEnd,
                                   String plan, boolean opportunities) {}
