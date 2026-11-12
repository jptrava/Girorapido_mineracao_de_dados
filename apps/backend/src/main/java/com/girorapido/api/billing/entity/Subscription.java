package com.girorapido.api.billing.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

@Entity
@Table(name = "subscriptions")
public class Subscription {

    /** Status do Stripe que liberam o acesso aos dados. */
    private static final Set<String> ACTIVE_STATUSES = Set.of("active", "trialing");

    /**
     * Status terminais do Stripe: a assinatura acabou de vez e só uma nova Checkout resolve.
     * Os demais (past_due, unpaid...) ainda se resolvem no portal, sem criar assinatura nova.
     */
    private static final Set<String> ENDED_STATUSES = Set.of("canceled", "incomplete_expired");

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "user_id", nullable = false, unique = true)
    private UUID userId;

    @Column(name = "stripe_customer_id", nullable = false, length = 255)
    private String stripeCustomerId;

    @Column(name = "stripe_subscription_id", nullable = false, unique = true, length = 255)
    private String stripeSubscriptionId;

    @Column(nullable = false, length = 50)
    private String status;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Plan plan;

    @Column(name = "current_period_end")
    private Instant currentPeriodEnd;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    protected Subscription() {}

    public Subscription(UUID userId, String stripeCustomerId, String stripeSubscriptionId,
                        String status, Plan plan, Instant currentPeriodEnd) {
        this.userId = userId;
        this.stripeCustomerId = stripeCustomerId;
        this.stripeSubscriptionId = stripeSubscriptionId;
        update(status, plan, currentPeriodEnd);
    }

    public void update(String status, Plan plan, Instant currentPeriodEnd) {
        this.status = status;
        this.plan = plan;
        this.currentPeriodEnd = currentPeriodEnd;
        this.updatedAt = Instant.now();
    }

    /** Nova assinatura do mesmo usuário (reassinatura): troca o id da assinatura no Stripe. */
    public void renew(String stripeCustomerId, String stripeSubscriptionId, String status, Plan plan, Instant currentPeriodEnd) {
        this.stripeCustomerId = stripeCustomerId;
        this.stripeSubscriptionId = stripeSubscriptionId;
        update(status, plan, currentPeriodEnd);
    }

    public boolean hasEnded() {
        return ENDED_STATUSES.contains(status);
    }

    public boolean isActive() {
        return ACTIVE_STATUSES.contains(status);
    }

    public UUID getUserId() { return userId; }
    public String getStripeCustomerId() { return stripeCustomerId; }
    public String getStripeSubscriptionId() { return stripeSubscriptionId; }
    public String getStatus() { return status; }
    public Plan getPlan() { return plan; }
    public Instant getCurrentPeriodEnd() { return currentPeriodEnd; }
}
