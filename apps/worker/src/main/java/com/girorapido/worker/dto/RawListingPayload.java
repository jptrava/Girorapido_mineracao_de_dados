package com.girorapido.worker.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Payload bruto recebido via Redis Stream.
 * Campos obrigatórios refletem o mínimo para identificar e precificar um anúncio.
 * Campos opcionais (store, mileage, vehicleYear, originalUrl, publishedAt, brand, city)
 * dependem do portal de origem.
 *
 * <p>{@code brand} é usado apenas para compor o texto de entrada do {@link
 * com.girorapido.worker.processing.normalization.VehicleNormalizer} — o catálogo de
 * referência é indexado como "marca modelo" (ex.: "Nissan Kicks"), então sem a marca o
 * matching fuzzy quase nunca atinge o threshold de confiança, mesmo para modelos conhecidos.
 *
 * <p>{@code city} é a cidade do anunciante (ex.: "São Paulo", "Campinas"), usada para
 * filtros de ranking por cidade no backend.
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
    String originalUrl,
    Instant publishedAt,
    String brand,
    String city
) {}