-- Plano da assinatura (STANDARD | ULTIMATE). Assinaturas existentes ficam no plano de menor acesso.
ALTER TABLE subscriptions ADD COLUMN plan VARCHAR(20) NOT NULL DEFAULT 'STANDARD';
