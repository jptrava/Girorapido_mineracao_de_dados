package com.girorapido.api.billing.service;

/** Stripe sem configuração ou fora do ar: o cliente deve tentar de novo mais tarde. */
public class BillingUnavailableException extends RuntimeException {
    public BillingUnavailableException(String message) {
        super(message);
    }

    public BillingUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
