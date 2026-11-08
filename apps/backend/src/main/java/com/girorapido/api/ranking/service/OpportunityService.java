package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.OpportunityItemResponse;
import com.girorapido.api.ranking.dto.OpportunityModelResponse;
import com.girorapido.api.ranking.dto.OpportunityResponse;
import com.girorapido.api.ranking.dto.RankingFilters;
import com.girorapido.api.ranking.entity.PrivateListing;
import com.girorapido.api.ranking.entity.PrivateTarget;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import com.girorapido.api.ranking.repository.OpportunityModelStats;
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

    /** Com modelo + ano: todos os anúncios daquele alvo. Sem eles: a lista geral, com as regras de entrada. */
    public OpportunityResponse getOpportunities(RankingFilters filters, String model, Integer year, int page, int size) {
        String modelKey = RankingService.blankToNull(model);
        if (modelKey == null && year == null) {
            return getOpportunities(filters, page, size);
        }
        if (modelKey == null || year == null) {
            throw new IllegalArgumentException("model e year devem ser informados juntos");
        }
        validatePage(page, size);

        String state = RankingService.requireState(filters.region());
        return toResponse(repository.findModelListings(state, modelKey, year,
                RankingService.blankToNull(filters.city()), Instant.now().minus(maxAge), PageRequest.of(page, size)),
                state, page, size);
    }

    public OpportunityResponse getOpportunities(RankingFilters filters, int page, int size) {
        validatePage(page, size);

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

        return toResponse(listings, RankingService.requireState(filters.region()), page, size);
    }

    /** Top 30 da semana na UF, com as oportunidades de cada alvo; alvo sem oportunidade vem com contagem zero. */
    public List<OpportunityModelResponse> getModels(String region, String city) {
        String state = RankingService.requireState(region);
        List<PrivateTarget> targets = repository.findTargetsByState(state);
        if (targets.isEmpty()) {
            return List.of();
        }

        Map<String, OpportunityModelStats> stats = new HashMap<>();
        repository.findOpportunityStats(state, RankingService.blankToNull(city), null, null,
                        Instant.now().minus(maxAge), minReferenceCount, maxPriceRatio())
                .forEach(s -> stats.put(key(s.normalizedModel(), s.vehicleYear()), s));
        // Com referência mínima de 1 venda: quem só aparece aqui ficou de fora por poucas vendas.
        Set<String> withDiscount = repository.findOpportunityStats(state, RankingService.blankToNull(city), null, null,
                        Instant.now().minus(maxAge), 1, maxPriceRatio())
                .stream().map(s -> key(s.normalizedModel(), s.vehicleYear())).collect(Collectors.toSet());
        Map<String, BigDecimal> daysOnLot = daysOnLot(state,
                targets.stream().map(t -> t.getId().getNormalizedModel()).collect(Collectors.toSet()));

        return targets.stream().map(t -> {
            String modelYear = key(t.getId().getNormalizedModel(), t.getId().getVehicleYear());
            OpportunityModelStats s = stats.get(modelYear);
            return new OpportunityModelResponse(t.getId().getNormalizedModel(), t.getId().getVehicleYear(), t.getRank(),
                    daysOnLot.get(modelYear), s == null ? 0 : s.opportunityCount(), s == null ? null : s.bestMargin(),
                    s == null && withDiscount.contains(modelYear));
        }).toList();
    }

    private static void validatePage(int page, int size) {
        if (page < 0) {
            throw new IllegalArgumentException("page deve ser >= 0");
        }
        if (size < 1 || size > RankingService.MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("size deve estar entre 1 e " + RankingService.MAX_PAGE_SIZE);
        }
    }

    private Map<String, BigDecimal> daysOnLot(String state, Set<String> models) {
        Map<String, BigDecimal> result = new HashMap<>();
        metricRepository.findStateMetrics(state, GIRO_PERIOD_DAYS, models).forEach(m -> {
            if (m.getMedianDaysOnLot() != null) {
                result.put(key(m.getId().getNormalizedModel(), m.getId().getVehicleYear()), m.getMedianDaysOnLot());
            }
        });
        return result;
    }

    private OpportunityResponse toResponse(Page<PrivateListing> listings, String state, int page, int size) {
        Set<String> models = listings.getContent().stream()
                .map(PrivateListing::getNormalizedModel)
                .collect(Collectors.toSet());

        // Dados de giro em lote: uma consulta por página, não uma por anúncio.
        Map<String, Integer> ranks = new HashMap<>();
        Map<String, BigDecimal> daysOnLot = models.isEmpty() ? Map.of() : daysOnLot(state, models);
        if (!models.isEmpty()) {
            repository.findTargets(state, models).forEach(t ->
                    ranks.put(key(t.getId().getNormalizedModel(), t.getId().getVehicleYear()), t.getRank()));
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
