package com.girorapido.api.billing.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.entity.StripeEvent;
import com.girorapido.api.billing.repository.PendingSignupRepository;
import com.girorapido.api.billing.repository.StripeEventRepository;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import com.stripe.exception.SignatureVerificationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

/**
 * Processa os eventos do Stripe. É a única parte que cria contas e muda o status da assinatura:
 * o redirect do navegador nunca libera acesso.
 */
@Service
public class StripeWebhookService {

    private static final Logger log = LoggerFactory.getLogger(StripeWebhookService.class);

    private final StripeGateway stripe;
    private final StripeEventRepository eventRepository;
    private final PendingSignupRepository pendingRepository;
    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;

    public StripeWebhookService(StripeGateway stripe, StripeEventRepository eventRepository,
                                PendingSignupRepository pendingRepository, UserRepository userRepository,
                                SubscriptionRepository subscriptionRepository) {
        this.stripe = stripe;
        this.eventRepository = eventRepository;
        this.pendingRepository = pendingRepository;
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
    }

    /**
     * Transacional aqui (e não só em {@link #process}): a chamada interna não passa pelo proxy do Spring.
     *
     * @throws SignatureVerificationException assinatura inválida: o controller responde 400.
     */
    @Transactional
    public void handle(String payload, String signatureHeader) throws SignatureVerificationException {
        process(stripe.verifyEvent(payload, signatureHeader));
    }

    /**
     * Idempotente: o id do evento é gravado na mesma transação do efeito. Se algo falhar, tudo volta
     * atrás e o Stripe reenvia o evento.
     */
    public void process(JsonNode event) {
        String eventId = event.path("id").asText();
        if (eventRepository.existsById(eventId)) {
            log.info("Evento Stripe {} já processado, ignorando", eventId);
            return;
        }
        eventRepository.save(new StripeEvent(eventId));

        JsonNode object = event.path("data").path("object");
        switch (event.path("type").asText()) {
            case "checkout.session.completed" -> onCheckoutCompleted(object);
            case "customer.subscription.updated", "customer.subscription.deleted" -> onSubscriptionChanged(object);
            default -> log.debug("Evento Stripe {} ignorado", event.path("type").asText());
        }
    }

    private void onCheckoutCompleted(JsonNode session) {
        String payment = session.path("payment_status").asText();
        if (!payment.equals("paid") && !payment.equals("no_payment_required")) {
            log.info("Checkout {} sem pagamento confirmado ({}), conta não criada", session.path("id").asText(), payment);
            return;
        }
        String reference = session.path("client_reference_id").asText();
        if (reference.startsWith(BillingService.USER_REFERENCE_PREFIX)) {
            onResubscribed(session, reference);
            return;
        }
        UUID pendingId = parseUuid(reference);
        var pending = pendingId == null ? null : pendingRepository.findById(pendingId).orElse(null);
        if (pending == null) {
            log.warn("Checkout {} pago sem cadastro pendente (expirado ou já processado)", session.path("id").asText());
            return;
        }

        User user = userRepository.findByEmail(pending.getEmail())
                .orElseGet(() -> userRepository.save(new User(pending.getEmail(), pending.getPasswordHash(), UserRole.USER)));
        activate(user, session);
        pendingRepository.delete(pending);
        log.info("Conta criada após pagamento: {}", user.getEmail());
    }

    /** Usuário que já tinha conta pagou de novo: troca a assinatura encerrada pela nova. */
    private void onResubscribed(JsonNode session, String reference) {
        UUID userId = parseUuid(reference.substring(BillingService.USER_REFERENCE_PREFIX.length()));
        User user = userId == null ? null : userRepository.findById(userId).orElse(null);
        if (user == null) {
            log.warn("Checkout {} pago de usuário inexistente ({})", session.path("id").asText(), reference);
            return;
        }
        activate(user, session);
        log.info("Assinatura reativada: {}", user.getEmail());
    }

    /** Cria ou renova a assinatura do usuário a partir da assinatura real no Stripe. */
    private void activate(User user, JsonNode session) {
        // Status e fim do período vêm da assinatura em si, não do evento de checkout.
        JsonNode info = stripe.retrieveSubscription(session.path("subscription").asText());
        String customer = info.path("customer").asText();
        String subscriptionId = info.path("id").asText();
        String status = info.path("status").asText();
        Plan plan = stripe.planOf(info);
        subscriptionRepository.findByUserId(user.getId()).ifPresentOrElse(
                existing -> existing.renew(customer, subscriptionId, status, plan, periodEnd(info)),
                () -> subscriptionRepository.save(new Subscription(user.getId(), customer, subscriptionId, status, plan, periodEnd(info))));
    }

    private void onSubscriptionChanged(JsonNode subscription) {
        subscriptionRepository.findByStripeSubscriptionId(subscription.path("id").asText()).ifPresentOrElse(
                existing -> existing.update(subscription.path("status").asText(), stripe.planOf(subscription), periodEnd(subscription)),
                // ponytail: se este evento chegar antes do checkout.session.completed não há linha ainda;
                // o checkout relê a assinatura no Stripe, então o estado final fica correto.
                () -> log.debug("Assinatura {} ainda sem conta, ignorando", subscription.path("id").asText()));
    }

    /** Em APIs novas do Stripe o fim do período fica no item da assinatura, não na raiz. */
    private static Instant periodEnd(JsonNode subscription) {
        JsonNode end = subscription.has("current_period_end")
                ? subscription.get("current_period_end")
                : subscription.path("items").path("data").path(0).path("current_period_end");
        return end.canConvertToLong() && end.asLong() > 0 ? Instant.ofEpochSecond(end.asLong()) : null;
    }

    private static UUID parseUuid(String value) {
        try {
            return UUID.fromString(value);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
