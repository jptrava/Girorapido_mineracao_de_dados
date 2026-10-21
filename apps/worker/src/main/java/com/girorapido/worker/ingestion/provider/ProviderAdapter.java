package com.girorapido.worker.ingestion.provider;

import com.girorapido.worker.ingestion.CanonicalListing;

/**
 * Única peça específica por provedor: traduz o payload para o formato canônico.
 * Persistência e regras de negócio ficam no pipeline comum (docs/dados.md, seção 2.5).
 *
 * <p>Novo provedor = um {@code @Component} implementando esta interface.
 */
public interface ProviderAdapter {

    /** Chave do provedor no envelope (minúsculo, estável). Ex: {@code "webmotors"}. */
    String provider();

    /**
     * Traduz o payload. Payload inutilizável (sem preço, sem UF, sem modelo, versão
     * desconhecida) → {@link IllegalArgumentException}, que manda a mensagem para a DLQ.
     */
    CanonicalListing toCanonical(String payloadJson, int schemaVersion);
}
