package com.girorapido.api.billing.dto;

/** {@code status} é o do Stripe (null = nunca assinou); {@code canResubscribe}: precisa de nova Checkout. */
public record SubscriptionResponse(String status, boolean canResubscribe) {}
