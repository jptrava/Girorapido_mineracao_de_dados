package com.girorapido.api.billing.entity;

/** Plano de assinatura. STANDARD não acessa Oportunidades; ULTIMATE acessa o dashboard completo. */
public enum Plan {
    STANDARD(9900, "GiroRápido Padrão", false),
    ULTIMATE(24900, "GiroRápido Ultimate", true);

    private final long monthlyCents;
    private final String productName;
    private final boolean opportunities;

    Plan(long monthlyCents, String productName, boolean opportunities) {
        this.monthlyCents = monthlyCents;
        this.productName = productName;
        this.opportunities = opportunities;
    }

    /** Preço mensal em centavos; usado só quando o price_... do plano não está configurado. */
    public long monthlyCents() { return monthlyCents; }
    public String productName() { return productName; }
    public boolean hasOpportunities() { return opportunities; }

    /** Valor desconhecido ou ausente cai no plano de menor acesso. */
    public static Plan parse(String value) {
        try {
            return valueOf(value);
        } catch (IllegalArgumentException | NullPointerException e) {
            return STANDARD;
        }
    }
}
