package com.girorapido.api.billing.dto;

import java.time.Instant;

/**
 * {@code status} é o do Stripe (null = nunca assinou); {@code canResubscribe}: precisa de nova Checkout;
 * {@code currentPeriodEnd}: fim do período já pago (null se desconhecido).
 */
public record SubscriptionResponse(String status, boolean canResubscribe, Instant currentPeriodEnd) {}
