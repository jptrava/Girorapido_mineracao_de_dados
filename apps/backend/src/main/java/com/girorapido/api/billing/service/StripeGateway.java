package com.girorapido.api.billing.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.api.billing.entity.Plan;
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

    /** Tolerância padrão do Stripe contra replay de webhooks antigos. */
    private static final long WEBHOOK_TOLERANCE_SECONDS = 300;

    private final ObjectMapper mapper;
    private final String secretKey;
    private final String webhookSecret;
    private final String standardPriceId;
    private final String ultimatePriceId;
    private final String frontendUrl;

    public StripeGateway(ObjectMapper mapper,
                         @Value("${app.billing.stripe-secret-key:}") String secretKey,
                         @Value("${app.billing.stripe-webhook-secret:}") String webhookSecret,
                         @Value("${app.billing.stripe-price-standard:}") String standardPriceId,
                         @Value("${app.billing.stripe-price-ultimate:}") String ultimatePriceId,
                         @Value("${app.billing.frontend-url}") String frontendUrl) {
        this.mapper = mapper;
        this.secretKey = secretKey;
        this.webhookSecret = webhookSecret;
        this.standardPriceId = standardPriceId;
        this.ultimatePriceId = ultimatePriceId;
        this.frontendUrl = frontendUrl;
    }

    /**
     * Cria a Checkout Session de assinatura e devolve a URL. {@code clientReference} volta no webhook.
     * Com {@code customerId} (reassinatura) reaproveita o cliente do Stripe; sem ele, pré-preenche o e-mail.
     */
    public String createCheckoutSession(String clientReference, String email, String customerId,
                                        String cancelPath, Plan plan) {
        var item = SessionCreateParams.LineItem.builder().setQuantity(1L);
        String priceId = priceIdOf(plan);
        if (!priceId.isBlank()) {
            item.setPrice(priceId);
        } else {
            item.setPriceData(SessionCreateParams.LineItem.PriceData.builder()
                    .setCurrency("brl")
                    .setUnitAmount(plan.monthlyCents())
                    .setRecurring(SessionCreateParams.LineItem.PriceData.Recurring.builder()
                            .setInterval(SessionCreateParams.LineItem.PriceData.Recurring.Interval.MONTH)
                            .build())
                    .setProductData(SessionCreateParams.LineItem.PriceData.ProductData.builder()
                            .setName(plan.productName()).build())
                    .build());
        }
        var builder = SessionCreateParams.builder()
                .setMode(SessionCreateParams.Mode.SUBSCRIPTION)
                .setClientReferenceId(clientReference)
                // Plano de reserva quando o price_... não está configurado (ver planOf).
                .setSubscriptionData(SessionCreateParams.SubscriptionData.builder()
                        .putMetadata("plan", plan.name()).build())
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

    private String priceIdOf(Plan plan) {
        return plan == Plan.ULTIMATE ? ultimatePriceId : standardPriceId;
    }

    /**
     * Plano de uma assinatura do Stripe. O price_... vigente manda (cobre troca de plano pelo portal);
     * sem price configurado vale o metadata gravado no checkout; senão, o plano de menor acesso.
     */
    public Plan planOf(JsonNode subscription) {
        String price = subscription.path("items").path("data").path(0).path("price").path("id").asText("");
        if (!price.isBlank()) {
            for (Plan plan : Plan.values()) {
                if (price.equals(priceIdOf(plan))) return plan;
            }
        }
        return Plan.parse(subscription.path("metadata").path("plan").asText(null));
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

    /**
     * Página do Stripe que confirma a troca do preço da assinatura atual para o Ultimate (com prorata).
     * Mesma assinatura, sem cancelar nem criar outra. Exige STRIPE_PRICE_ULTIMATE e a troca de plano habilitada no portal.
     */
    public String createUpgradeSession(String customerId, String subscriptionId) {
        if (ultimatePriceId.isBlank()) {
            throw new BillingUnavailableException("Ultimate price not configured");
        }
        String itemId = retrieveSubscription(subscriptionId).path("items").path("data").path(0).path("id").asText();
        var confirm = com.stripe.param.billingportal.SessionCreateParams.FlowData.SubscriptionUpdateConfirm.builder()
                .setSubscription(subscriptionId)
                .addItem(com.stripe.param.billingportal.SessionCreateParams.FlowData.SubscriptionUpdateConfirm.Item.builder()
                        .setId(itemId).setPrice(ultimatePriceId).setQuantity(1L).build())
                .build();
        var params = com.stripe.param.billingportal.SessionCreateParams.builder()
                .setCustomer(customerId)
                .setLocale(com.stripe.param.billingportal.SessionCreateParams.Locale.PT_BR)
                .setReturnUrl(frontendUrl + "/dashboard")
                .setFlowData(com.stripe.param.billingportal.SessionCreateParams.FlowData.builder()
                        .setType(com.stripe.param.billingportal.SessionCreateParams.FlowData.Type.SUBSCRIPTION_UPDATE_CONFIRM)
                        .setSubscriptionUpdateConfirm(confirm).build())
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
