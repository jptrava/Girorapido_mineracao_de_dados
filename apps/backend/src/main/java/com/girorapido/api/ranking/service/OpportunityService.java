package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.OpportunityItemResponse;
import com.girorapido.api.ranking.dto.OpportunityResponse;
import com.girorapido.api.ranking.dto.RankingFilters;
import com.girorapido.api.ranking.entity.PrivateListing;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import com.girorapido.api.ranking.repository.PrivateListingRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Anúncios de particular dos modelos que mais giram, ordenados pela margem bruta estimada. Só leitura. */
@Service
public class OpportunityService {

    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

    /** Janela das métricas de giro mostradas no card. */
    private static final short GIRO_PERIOD_DAYS = 30;

    private final PrivateListingRepository repository;
    private final ModelMarketMetricRepository metricRepository;
    private final BigDecimal minDiscountPercent;
    private final int minReferenceCount;
    private final Duration maxAge;

    public OpportunityService(
            PrivateListingRepository repository,
            ModelMarketMetricRepository metricRepository,
            @Value("${app.opportunities.min-discount-percent:10}") BigDecimal minDiscountPercent,
            @Value("${app.opportunities.min-reference-count:5}") int minReferenceCount,
            @Value("${app.opportunities.freshness-hours:96}") long freshnessHours) {
        this.repository = repository;
        this.metricRepository = metricRepository;
        this.minDiscountPercent = minDiscountPercent;
        this.minReferenceCount = minReferenceCount;
        this.maxAge = Duration.ofHours(freshnessHours);
    }

    public OpportunityResponse getOpportunities(RankingFilters filters, int page, int size) {
        if (page < 0) {
            throw new IllegalArgumentException("page deve ser >= 0");
        }
        if (size < 1 || size > RankingService.MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("size deve estar entre 1 e " + RankingService.MAX_PAGE_SIZE);
        }

        String brand = RankingService.blankToNull(filters.brand());
        String search = RankingService.blankToNull(filters.search());

        Page<PrivateListing> listings = repository.findOpportunities(
                RankingService.requireState(filters.region()),
                RankingService.blankToNull(filters.city()),
                brand == null ? null : brand.toUpperCase(),
                search == null ? null : RankingService.escapeLike(search),
                Instant.now().minus(maxAge),
                minReferenceCount,
                maxPriceRatio(),
                PageRequest.of(page, size));

        String state = RankingService.requireState(filters.region());
        Set<String> models = listings.getContent().stream()
                .map(PrivateListing::getNormalizedModel)
                .collect(Collectors.toSet());

        // Dados de giro em lote: uma consulta por página, não uma por anúncio.
        Map<String, Integer> ranks = new HashMap<>();
        Map<String, BigDecimal> daysOnLot = new HashMap<>();
        if (!models.isEmpty()) {
            repository.findTargets(state, models).forEach(t ->
                    ranks.put(key(t.getId().getNormalizedModel(), t.getId().getVehicleYear()), t.getRank()));
            metricRepository.findStateMetrics(state, GIRO_PERIOD_DAYS, models).forEach(m -> {
                if (m.getMedianDaysOnLot() != null) {
                    daysOnLot.put(key(m.getId().getNormalizedModel(), m.getId().getVehicleYear()), m.getMedianDaysOnLot());
                }
            });
        }

        List<OpportunityItemResponse> content = listings.getContent().stream()
                .map(l -> toItem(l, ranks, daysOnLot))
                .toList();
        return new OpportunityResponse(content, page, size, listings.getTotalElements(), listings.getTotalPages(),
                repository.hasTargets(state));
    }

    public List<String> getCities(String region) {
        return repository.findOpportunityCities(RankingService.requireState(region), null, null, null,
                Instant.now().minus(maxAge), minReferenceCount, maxPriceRatio());
    }

    public List<String> getBrands(String region) {
        return repository.findOpportunityBrands(RankingService.requireState(region), null, null, null,
                Instant.now().minus(maxAge), minReferenceCount, maxPriceRatio());
    }

    private BigDecimal maxPriceRatio() {
        return BigDecimal.ONE.subtract(minDiscountPercent.divide(HUNDRED));
    }

    private static String key(String model, Integer year) {
        return model + "|" + year;
    }

    /** Atributo booleano da OLX; null quando o anúncio não informou. */
    private static Boolean booleanAttribute(PrivateListing l, String name) {
        return l.getAttributes().get(name) instanceof Boolean value ? value : null;
    }

    private OpportunityItemResponse toItem(PrivateListing l, Map<String, Integer> ranks, Map<String, BigDecimal> daysOnLot) {
        String modelYear = key(l.getNormalizedModel(), l.getVehicleYear());
        BigDecimal margin = l.getReferencePrice().subtract(l.getPrice());
        BigDecimal discount = margin.multiply(HUNDRED).divide(l.getReferencePrice(), 4, RoundingMode.HALF_UP);
        return new OpportunityItemResponse(
                l.getExternalId(), l.getNormalizedModel(), l.getBrand(), l.getVehicleYear(), l.getVersion(),
                l.getPrice(), l.getOldPrice(), l.getReferencePrice(), l.getReferenceCount(),
                margin, discount.setScale(1, RoundingMode.HALF_UP),
                l.getMileage(), l.getReferenceMileage(),
                l.getCity(), l.getNeighborhood(), l.getState(),
                l.getPublishedAt(), l.getFirstSeenAt(), l.getLastSeenAt(),
                l.getImageUrl(),
                booleanAttribute(l, "hasAuction"), booleanAttribute(l, "isSettled"),
                daysOnLot.get(modelYear), ranks.get(modelYear),
                l.getOriginalUrl());
    }
}
