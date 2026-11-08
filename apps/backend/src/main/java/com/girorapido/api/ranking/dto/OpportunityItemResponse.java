package com.girorapido.api.ranking.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** Anúncio de particular com a margem bruta estimada (preço FIPE da versão − preço do anúncio). {@code verify} = desconto acima do limite de sanidade: pode ser golpe ou erro de digitação. Campos sem dado vêm nulos: {@code oldPrice}, {@code mileage}, {@code referenceMileage}, {@code publishedAt}, {@code imageUrl}, {@code hasAuction}, {@code isSettled} e {@code medianDaysOnLot}. */
public record OpportunityItemResponse(
        String externalId,
        String normalizedModel,
        String brand,
        Integer vehicleYear,
        String version,
        BigDecimal price,
        BigDecimal oldPrice,
        BigDecimal referencePrice,
        BigDecimal marginValue,
        BigDecimal marginPercent,
        boolean verify,
        Integer mileage,
        Integer referenceMileage,
        String city,
        String neighborhood,
        String state,
        Instant publishedAt,
        Instant firstSeenAt,
        Instant lastSeenAt,
        String imageUrl,
        Boolean hasAuction,
        Boolean isSettled,
        BigDecimal medianDaysOnLot,
        Integer rank,
        String url
) {}
