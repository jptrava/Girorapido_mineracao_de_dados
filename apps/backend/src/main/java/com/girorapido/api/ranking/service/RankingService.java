package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.dto.RankingOverviewResponse.MatrixPoint;
import com.girorapido.api.ranking.entity.Listing;
import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import com.girorapido.api.ranking.repository.*;
import org.springframework.data.domain.Limit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.stream.IntStream;

/**
 * Leitura do ranking (docs/dados.md, Parte 4). O backend não calcula métricas a partir de
 * {@code listings}: só lê, filtra e agrega o read model escrito pelo worker.
 */
@Service
public class RankingService {

    static final int MAX_PAGE_SIZE = 100;
    static final int MATRIX_POINTS = 50;
    static final int DETAIL_LISTINGS = 50;

    /** {@code vehicle_year} da linha "todos os anos" (nível modelo). */
    static final int ALL_YEARS = 0;

    private static final Set<String> UFS = Set.of(
            "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
            "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO");

    private final ModelMarketMetricRepository metricRepository;
    private final ListingRepository listingRepository;

    public RankingService(ModelMarketMetricRepository metricRepository, ListingRepository listingRepository) {
        this.metricRepository = metricRepository;
        this.listingRepository = listingRepository;
    }

    // ------------------------------------------------------------------ //
    //  GET /ranking                                                        //
    // ------------------------------------------------------------------ //

    public RankingResponse getRanking(RankingFilters filters, String sortBy, String sortDirection, int page, int size) {
        if (page < 0) {
            throw new IllegalArgumentException("page deve ser >= 0");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("size deve estar entre 1 e " + MAX_PAGE_SIZE);
        }

        Page<ModelMarketMetric> metrics = metricRepository.findByFilters(
                toQuery(filters), PageRequest.of(page, size, resolveSort(sortBy, sortDirection)));

        List<RankingItemResponse> content = IntStream.range(0, metrics.getContent().size())
                .mapToObj(i -> toItem((long) page * size + i + 1, metrics.getContent().get(i)))
                .toList();

        return new RankingResponse(content, page, size, metrics.getTotalElements(), metrics.getTotalPages());
    }

    /**
     * Ordenação da tabela. Colunas: score (padrão), days, price, sales, new, stock, age, model, year.
     * Métricas nulas (ex.: giro sem venda) ficam no final em qualquer direção.
     */
    static Sort resolveSort(String sortBy, String sortDirection) {
        String column = sortBy == null || sortBy.isBlank() ? "score" : sortBy.toLowerCase();
        // Sem direção: score do maior para o menor; demais colunas em ordem crescente.
        Sort.Direction direction = sortDirection == null || sortDirection.isBlank()
                ? ("score".equals(column) ? Sort.Direction.DESC : Sort.Direction.ASC)
                : Sort.Direction.fromString(sortDirection);

        Sort.Order primary = switch (column) {
            case "score" -> new Sort.Order(direction, "rankingScore");
            case "days"  -> new Sort.Order(direction, "medianDaysOnLot").nullsLast();
            case "price" -> new Sort.Order(direction, "medianPriceActive").nullsLast();
            case "sales" -> new Sort.Order(direction, "soldCount");
            case "new"   -> new Sort.Order(direction, "newCount");
            case "stock" -> new Sort.Order(direction, "activeCount");
            case "age"   -> new Sort.Order(direction, "medianStockAgeDays").nullsLast();
            case "model" -> new Sort.Order(direction, "id.normalizedModel");
            case "year"  -> new Sort.Order(direction, "id.vehicleYear");
            default -> throw new IllegalArgumentException("sortBy inválido: " + sortBy);
        };
        return Sort.by(primary, Sort.Order.asc("id.normalizedModel"), Sort.Order.asc("id.vehicleYear"));
    }

    // ------------------------------------------------------------------ //
    //  GET /ranking/overview                                               //
    // ------------------------------------------------------------------ //

    public RankingOverviewResponse getOverview(RankingFilters filters) {
        MetricQuery query = toQuery(filters);
        OverviewTotals totals = metricRepository.overviewTotals(query);

        List<MatrixPoint> matrix = metricRepository.findMatrix(query, Limit.of(MATRIX_POINTS)).stream()
                .map(m -> new MatrixPoint(m.getId().getNormalizedModel(), m.getId().getVehicleYear(),
                        m.getMedianDaysOnLot(), m.getMedianPriceActive(), m.getSoldCount()))
                .toList();

        long sold = orZero(totals.soldCount());
        long active = orZero(totals.activeCount());

        return new RankingOverviewResponse(
                orZero(totals.rowCount()),
                active,
                orZero(totals.newCount()),
                sold,
                weightedAverage(totals.daysTimesSold(), sold),
                weightedAverage(totals.priceTimesStock(), active),
                matrix.isEmpty() ? null : matrix.get(0),
                matrix
        );
    }

    // ------------------------------------------------------------------ //
    //  GET /ranking/details                                                //
    // ------------------------------------------------------------------ //

    public RankingDetailResponse getDetail(String region, String model, int year, String city, PeriodType period) {
        String state = requireState(region);
        String cityKey = blankToNull(city);
        short periodDays = periodDays(period);

        ModelMarketMetric metric = metricRepository
                .findById(new ModelMarketMetricId(model, year, state, cityKey == null ? "" : cityKey, periodDays))
                .orElseThrow(() -> new NoSuchElementException("Linha do ranking não encontrada"));

        PriceRangeRow range = listingRepository.priceRange(model, year, state, cityKey);
        Instant now = Instant.now();
        List<ListingSummaryResponse> listings = listingRepository
                .findActiveForDetail(model, year, state, cityKey, Limit.of(DETAIL_LISTINGS)).stream()
                .map(l -> toListingSummary(l, now))
                .toList();

        List<RankingDetailResponse.YearSummary> otherYears = metricRepository
                .findYears(model, state, cityKey == null ? "" : cityKey, periodDays).stream()
                .filter(m -> m.getId().getVehicleYear() != year)
                .map(m -> new RankingDetailResponse.YearSummary(m.getId().getVehicleYear(),
                        m.getMedianPriceActive(), m.getMedianDaysOnLot(), m.getSoldCount(), m.getActiveCount()))
                .toList();

        return new RankingDetailResponse(
                model,
                year,
                new RankingDetailResponse.Metrics(
                        metric.getBrand(), metric.getActiveCount(), metric.getNewCount(), metric.getSoldCount(),
                        metric.getAvgDaysOnLot(), metric.getMedianDaysOnLot(), metric.getMedianStockAgeDays(),
                        metric.getAvgPriceActive(), metric.getMedianPriceActive(),
                        metric.getAvgPriceSold(), metric.getMedianPriceSold(),
                        metric.getRankingScore(), metric.getUpdatedAt()),
                new RankingDetailResponse.PriceRange(range.min(), range.max()),
                orZero(range.total()),
                listings,
                otherYears
        );
    }

    // ------------------------------------------------------------------ //
    //  GET /ranking/cities e /ranking/brands                               //
    // ------------------------------------------------------------------ //

    public List<String> getCities(String region) {
        return metricRepository.findCities(requireState(region));
    }

    public List<String> getBrands(String region) {
        return metricRepository.findBrands(requireState(region));
    }

    // ------------------------------------------------------------------ //
    //  Conversões                                                          //
    // ------------------------------------------------------------------ //

    /** Filtros da API → consulta do read model (UF validada, cidade '' = UF, nível → faixa de ano). */
    static MetricQuery toQuery(RankingFilters f) {
        String level = f.level() == null ? "year" : f.level().toLowerCase();
        int minYear;
        int maxYear;
        switch (level) {
            case "model" -> { minYear = ALL_YEARS; maxYear = ALL_YEARS; }
            case "year" -> {
                minYear = Math.max(1, f.minYear() == null ? 1 : f.minYear());
                maxYear = f.maxYear() == null ? Integer.MAX_VALUE : f.maxYear();
            }
            default -> throw new IllegalArgumentException("level inválido: " + f.level() + " (use year ou model)");
        }

        String city = blankToNull(f.city());
        String search = blankToNull(f.search());
        String brand = blankToNull(f.brand());

        return new MetricQuery(
                requireState(f.region()),
                city == null ? "" : city,
                periodDays(f.period()),
                minYear,
                maxYear,
                search == null ? null : escapeLike(search),
                brand == null ? null : brand.toUpperCase(),
                f.minDays(), f.maxDays(), f.minPrice(), f.maxPrice(), f.minSales());
    }

    private static RankingItemResponse toItem(long position, ModelMarketMetric m) {
        return new RankingItemResponse(position, m.getId().getNormalizedModel(), m.getBrand(),
                m.getId().getVehicleYear(), m.getMedianDaysOnLot(), m.getMedianPriceActive(),
                m.getSoldCount(), m.getNewCount(), m.getActiveCount(), m.getMedianStockAgeDays(),
                m.getRankingScore());
    }

    private static ListingSummaryResponse toListingSummary(Listing l, Instant now) {
        Instant lotStart = l.getPublishedAt() != null ? l.getPublishedAt() : l.getFirstSeenAt();
        BigDecimal daysOnLot = BigDecimal.valueOf(Duration.between(lotStart, now).toSeconds() / 86_400.0)
                .setScale(1, RoundingMode.HALF_UP);
        return new ListingSummaryResponse(l.getStore(), l.getPrice(), l.getMileage(), l.getVehicleYear(),
                l.getVersion(), l.getEngine(), l.getTransmission(), l.getCity(), daysOnLot, l.getOriginalUrl());
    }

    static short periodDays(PeriodType period) {
        return period == PeriodType.LAST_7_DAYS ? (short) 7 : (short) 30;
    }

    static String requireState(String region) {
        String state = region == null ? "" : region.trim().toUpperCase();
        if (!UFS.contains(state)) {
            throw new IllegalArgumentException("region inválida: " + region + " (use a sigla da UF, ex: SP)");
        }
        return state;
    }

    /** Escapa os curingas do LIKE para que {@code %} e {@code _} digitados sejam literais (ESCAPE '\\'). */
    static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    private static BigDecimal weightedAverage(BigDecimal weightedSum, long weight) {
        return weightedSum == null || weight == 0
                ? null
                : weightedSum.divide(BigDecimal.valueOf(weight), 2, RoundingMode.HALF_UP);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static long orZero(Long value) {
        return value == null ? 0 : value;
    }
}
