package com.girorapido.worker.ingestion;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

/**
 * Formato comum que o pipeline entende, produzido pelo adapter de cada provedor
 * (docs/dados.md, seção 2.5). Espelha as colunas de {@code listings}.
 *
 * @param brand      marca do provedor estruturado; null em texto livre
 * @param model      modelo do provedor estruturado; null em texto livre
 * @param rawModel   texto original do modelo (sempre)
 * @param attributes extras do provedor → {@code listings.attributes}
 */
public record CanonicalListing(
        String brand,
        String model,
        String rawModel,
        Integer vehicleYear,
        String version,
        String engine,
        String transmission,
        String state,
        String city,
        BigDecimal price,
        Integer mileage,
        String store,
        String originalUrl,
        Instant publishedAt,
        Map<String, Object> attributes
) {}
