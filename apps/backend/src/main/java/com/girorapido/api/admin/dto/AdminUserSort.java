package com.girorapido.api.admin.dto;

/** Ordem da tabela de contas no painel. */
public enum AdminUserSort {
    /** Mais novas primeiro. */
    CREATED,
    /** Acesso mais recente primeiro; quem nunca acessou fica no fim. */
    LAST_ACCESS
}
