package com.girorapido.api.billing.dto;

/** {@code ready}: pagamento confirmado e conta criada (já dá para entrar). */
public record CheckoutStatusResponse(boolean ready) {}
