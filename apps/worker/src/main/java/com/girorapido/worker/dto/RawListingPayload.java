package com.girorapido.worker.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Payload bruto recebido via Redis Stream.
 * Campos obrigatórios refletem o mínimo para identificar e precificar um anúncio.
 * Campos opcionais (store, mileage, vehicleYear, originalUrl, publishedAt, brand, city,
 * version, transmission) dependem do portal de origem.
 *
 * <p>{@code brand} é usado apenas para compor o texto de entrada do {@link
 * com.girorapido.worker.processing.normalization.VehicleNormalizer} — o catálogo de
 * referência é indexado como "marca modelo" (ex.: "Nissan Kicks"), então sem a marca o
 * matching fuzzy quase nunca atinge o threshold de confiança, mesmo para modelos conhecidos.
 *
 * <p>{@code city} é a cidade do anunciante (ex.: "São Paulo", "Campinas"), usada para
 * filtros de ranking por cidade no backend.
 *
 * <p>{@code version} é a versão/trim do veículo no portal (ex.: "1.6 COMFORT PLUS FLEX
 * 16V AUT."). Informação valiosa para o usuário do site e persistida em {@code listings.version}.
 *
 * <p>{@code transmission} é o tipo de câmbio (ex.: "Automática", "Manual").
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
    String city,
    String version,
    String transmission
) {}