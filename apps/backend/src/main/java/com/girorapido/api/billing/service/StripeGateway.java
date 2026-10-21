package com.girorapido.api.billing.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.exception.StripeException;
import com.stripe.model.StripeObject;
import com.stripe.model.Subscription;
import com.stripe.model.checkout.Session;
import com.stripe.net.RequestOptions;
import com.stripe.net.Webhook;
import com.stripe.param.checkout.SessionCreateParams;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Única classe que fala com o SDK do Stripe. Devolve JSON cru (parseado com Jackson) para
 * não depender do formato de cada versão da API do Stripe.
 */
@Component
public class StripeGateway {

    private static final Logger log = LoggerFactory.getLogger(StripeGateway.class);

    /** Preço mensal em centavos (R$ 99,90). Usado só quando STRIPE_PRICE_ID não está definido. */
    private static final long DEFAULT_MONTHLY_AMOUNT_CENTS = 9990;

    /** Tolerância padrão do Stripe contra replay de webhooks antigos. */
    private static final long WEBHOOK_TOLERANCE_SECONDS = 300;

    private final ObjectMapper mapper;
    private final String secretKey;
    private final String webhookSecret;
    private final String priceId;
    private final String frontendUrl;

    public StripeGateway(ObjectMapper mapper,
                         @Value("${app.billing.stripe-secret-key:}") String secretKey,
                         @Value("${app.billing.stripe-webhook-secret:}") String webhookSecret,
                         @Value("${app.billing.stripe-price-id:}") String priceId,
                         @Value("${app.billing.frontend-url}") String frontendUrl) {
        this.mapper = mapper;
        this.secretKey = secretKey;
        this.webhookSecret = webhookSecret;
        this.priceId = priceId;
        this.frontendUrl = frontendUrl;
    }

    /**
     * Cria a Checkout Session de assinatura e devolve a URL. {@code clientReference} volta no webhook.
     * Com {@code customerId} (reassinatura) reaproveita o cliente do Stripe; sem ele, pré-preenche o e-mail.
     */
    public String createCheckoutSession(String clientReference, String email, String customerId, String cancelPath) {
        var item = SessionCreateParams.LineItem.builder().setQuantity(1L);
        if (!priceId.isBlank()) {
            item.setPrice(priceId);
        } else {
            item.setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                    .setCurrency("brl")
                    .setUnitAmount(DEFAULT_MONTHLY_AMOUNT_CENTS)
                    .setRecurring(SessionCreateParams.LineItem.PriceData.Recurring.builder()
                            .setInterval(SessionCreateParams.LineItem.PriceData.Recurring.Interval.MONTH)
                            .build())
                    .setProductData(SessionCreateParams.LineItem.PriceData.ProductData.builder()
                            .setName("GiroRápido").build())
                    .build());
        }
        var builder = SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                .setClientReferenceId(clientReference)
                .setLocale(SessionCreateParams.Locale.PT_BR)
                .addLineItem(item.build())
                .setSuccessUrl(frontendUrl + "/checkout/sucesso?session_id={CHECKOUT_SESSION_ID}")
                .setCancelUrl(frontendUrl + cancelPath);
        if (customerId != null) {
            builder.setCustomer(customerId);
        } else {
            builder.setCustomerEmail(email);
        }
        var params = builder.build();
        try {
            return Session.create(params, options()).getUrl();
        } catch (StripeException e) {
            throw unavailable(e);
        }
    }

    public String createPortalSession(String customerId) {
        var params = com.stripe.param.billingportal.SessionCreateParams.builder()
                .setCustomer(customerId)
                .setLocale(com.stripe.param.billingportal.SessionCreateParams.Locale.PT_BR)
                .setReturnUrl(frontendUrl + "/dashboard")
                .build();
        try {
            return com.stripe.model.billingportal.Session.create(params, options()).getUrl();
        } catch (StripeException e) {
            throw unavailable(e);
        }
    }

    public JsonNode retrieveSubscription(String subscriptionId) {
        try {
            return toJson(Subscription.retrieve(subscriptionId, options()));
        } catch (StripeException e) {
            throw unavailable(e);
        }
    }

    public JsonNode retrieveSession(String sessionId) {
        try {
            return toJson(Session.retrieve(sessionId, options()));
        } catch (StripeException e) {
            throw unavailable(e);
        }
    }

    /** Confere a assinatura do webhook (HMAC) e devolve o evento como JSON. */
    public JsonNode verifyEvent(String payload, String signatureHeader) throws SignatureVerificationException {
        if (webhookSecret.isBlank()) {
            throw new BillingUnavailableException("Stripe webhook secret not configured");
        }
        // Só a assinatura (HMAC + tolerância de relógio): o parse do evento é nosso, com Jackson.
        Webhook.Signature.verifyHeader(payload, signatureHeader, webhookSecret, WEBHOOK_TOLERANCE_SECONDS);
        try {
            return mapper.readTree(payload);
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid webhook payload");
        }
    }

    private RequestOptions options() {
        if (secretKey.isBlank()) {
            throw new BillingUnavailableException("Stripe not configured");
        }
        return RequestOptions.builder().setApiKey(secretKey).build();
    }

    private JsonNode toJson(StripeObject object) {
        try {
            return mapper.readTree(object.toJson());
        } catch (Exception e) {
            throw new BillingUnavailableException("Invalid Stripe response", e);
        }
    }

    private BillingUnavailableException unavailable(StripeException e) {
        log.error("Falha na chamada ao Stripe: {}", e.getMessage());
        return new BillingUnavailableException("Stripe request failed", e);
    }
}
