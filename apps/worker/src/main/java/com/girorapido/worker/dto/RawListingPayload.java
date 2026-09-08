package com.girorapido.worker.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Payload bruto recebido via Redis Stream.
 * Campos obrigatórios refletem o mínimo para identificar e precificar um anúncio.
 * Campos opcionais (store, mileage, vehicleYear, originalUrl) dependem do portal de origem.
 */
public record RawListingPayload(
    String externalId,
    String portal,
    String model,
    BigDecimal price,
    String location,
    Instant seenAt,
    String store,
    Integer mileage,
    Integer vehicleYear,
    String originalUrl
) {}