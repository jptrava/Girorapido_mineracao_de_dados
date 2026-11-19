package com.girorapido.api.billing.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.girorapido.api.auth.dto.RegisterRequest;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.service.AuthService;
import com.girorapido.api.billing.dto.SubscriptionResponse;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.billing.entity.PendingSignup;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.PendingSignupRepository;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.NoSuchElementException;

@Service
public class BillingService {

    private final UserRepository userRepository;
    private final PendingSignupRepository pendingRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final PasswordEncoder passwordEncoder;
    private final StripeGateway stripe;

    public BillingService(UserRepository userRepository, PendingSignupRepository pendingRepository,
                          SubscriptionRepository subscriptionRepository, PasswordEncoder passwordEncoder,
                          StripeGateway stripe) {
        this.userRepository = userRepository;
        this.pendingRepository = pendingRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.passwordEncoder = passwordEncoder;
        this.stripe = stripe;
    }

    /** Guarda o cadastro como pendente e devolve a URL do Checkout. A conta só nasce no webhook. */
    public String startCheckout(RegisterRequest request) {
        String email = AuthService.normalizeEmail(request.email());
        if (userRepository.findByEmail(email).isPresent()) {
            throw new IllegalArgumentException("Email already registered");
        }

        String hash = passwordEncoder.encode(request.password());
        PendingSignup pending = pendingRepository.findByEmail(email).orElse(null);
        if (pending == null) {
            pending = new PendingSignup(email, hash);
        } else {
            pending.refresh(hash);
        }
        pending = pendingRepository.save(pending);
        return stripe.createCheckoutSession(pending.getId().toString(), email, null, "/create-account", request.plan());
    }

    /** Referência dos checkouts de reassinatura; os de cadastro novo usam o id do cadastro pendente. */
    public static final String USER_REFERENCE_PREFIX = "user:";

    /** Reassinatura: novo checkout para quem já tem conta mas cuja assinatura acabou (ou nunca existiu). */
    public String startResubscribe(User user, Plan requested) {
        var subscription = subscriptionRepository.findByUserId(user.getId());
        if (subscription.isPresent() && !subscription.get().hasEnded()) {
            // Ativa, atrasada etc.: nada de assinatura duplicada; o portal resolve.
            throw new IllegalArgumentException("Subscription not ended");
        }
        String customerId = subscription.map(Subscription::getStripeCustomerId).orElse(null);
        // Sem plano pedido, volta para o que a pessoa tinha (ou o padrão, se nunca assinou).
        Plan plan = requested != null ? requested : subscription.map(Subscription::getPlan).orElse(Plan.STANDARD);
        return stripe.createCheckoutSession(USER_REFERENCE_PREFIX + user.getId(), user.getEmail(), customerId, "/assinatura", plan);
    }

    public SubscriptionResponse subscriptionOf(User user) {
        boolean admin = user.getRole() == UserRole.ADMIN;
        return subscriptionRepository.findByUserId(user.getId())
                .map(s -> new SubscriptionResponse(s.getStatus(), s.hasEnded(), s.getCurrentPeriodEnd(), s.getPlan().name(),
                        admin || (s.isActive() && s.getPlan().hasOpportunities())))
                .orElse(new SubscriptionResponse(null, true, null, null, admin));
    }

    /**
     * A página de sucesso consulta até o webhook gravar a assinatura desta sessão
     * (vale para cadastro novo e reassinatura: nos dois o webhook cria/renova a linha).
     */
    public boolean isCheckoutReady(String sessionId) {
        JsonNode session = stripe.retrieveSession(sessionId);
        String paymentStatus = session.path("payment_status").asText();
        if (!paymentStatus.equals("paid") && !paymentStatus.equals("no_payment_required")) {
            return false;
        }
        String subscriptionId = session.path("subscription").asText("");
        return !subscriptionId.isEmpty() && subscriptionRepository.findByStripeSubscriptionId(subscriptionId).isPresent();
    }

    /** Upgrade Padrão → Ultimate na mesma assinatura (página de confirmação do Stripe). */
    public String upgradeUrl(User user) {
        var subscription = subscriptionRepository.findByUserId(user.getId())
                .orElseThrow(() -> new NoSuchElementException("Subscription not found"));
        if (!subscription.isActive() || subscription.getPlan() != Plan.STANDARD
                || subscription.getStripeSubscriptionId() == null) {
            throw new IllegalArgumentException("Upgrade not available");
        }
        return stripe.createUpgradeSession(subscription.getStripeCustomerId(), subscription.getStripeSubscriptionId());
    }

    public String portalUrl(User user) {
        var subscription = subscriptionRepository.findByUserId(user.getId())
                .filter(s -> s.getStripeCustomerId() != null)
                .orElseThrow(() -> new NoSuchElementException("Subscription not found"));
        return stripe.createPortalSession(subscription.getStripeCustomerId());
    }
}
