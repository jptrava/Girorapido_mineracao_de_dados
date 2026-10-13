-- Assinatura (Stripe): a conta só nasce depois do pagamento confirmado pelo webhook.

-- Cadastro aguardando o checkout. Guarda só o hash da senha; vira `users` no webhook.
CREATE TABLE pending_signups (
    id            UUID PRIMARY KEY,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT uq_pending_signups_email UNIQUE (email)
);

CREATE TABLE subscriptions (
    id                     UUID PRIMARY KEY,
    user_id                UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    stripe_customer_id     VARCHAR(255) NOT NULL,
    stripe_subscription_id VARCHAR(255) NOT NULL,
    status                 VARCHAR(50)  NOT NULL,
    current_period_end     TIMESTAMPTZ,
    updated_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT uq_subscriptions_user UNIQUE (user_id),
    CONSTRAINT uq_subscriptions_stripe_subscription UNIQUE (stripe_subscription_id)
);

-- Eventos do Stripe já processados (o Stripe reenvia; o webhook precisa ser idempotente).
CREATE TABLE stripe_events (
    event_id     VARCHAR(255) PRIMARY KEY,
    processed_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);
