-- Painel admin: conta criada sem pagar no Stripe e data de criação das contas.
ALTER TABLE users ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- Assinatura concedida pelo admin não tem cliente/assinatura no Stripe.
ALTER TABLE subscriptions ALTER COLUMN stripe_customer_id DROP NOT NULL;
ALTER TABLE subscriptions ALTER COLUMN stripe_subscription_id DROP NOT NULL;
ALTER TABLE subscriptions ADD COLUMN source VARCHAR(20) NOT NULL DEFAULT 'STRIPE';
