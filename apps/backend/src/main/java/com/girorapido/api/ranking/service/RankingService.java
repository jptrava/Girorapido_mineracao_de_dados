package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.entity.Listing;
import com.girorapido.api.ranking.entity.ListingStatus;
import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.repository.ListingRepository;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.stream.IntStream;

@Service
public class RankingService {

    private final ModelMarketMetricRepository metricRepository;
    private final ListingRepository listingRepository;

    public RankingService(
            ModelMarketMetricRepository metricRepository,
            ListingRepository listingRepository
    ) {
        this.metricRepository = metricRepository;
        this.listingRepository = listingRepository;
    }

    /** Escapa os curingas do LIKE para que {@code %} e {@code _} digitados sejam literais (ESCAPE '\\'). */
    static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }

    /**
     * Converte o parâmetro {@code sortBy} do frontend em ordenação da entidade, lendo as
     * colunas da janela ({@code period}) pedida. Valores aceitos: {@code days}, {@code sales},
     * {@code price}, {@code model}; sem valor, ordena pelo ranking score da janela (DESC),
     * que combina menor tempo de pátio com maior volume de vendas.
     *
     * <p>Modelos sem venda na janela (média nula) ficam sempre no final.
     */
    private Sort resolveSort(PeriodType period, String sortBy, String sortDirection) {
        boolean weekly = period == PeriodType.LAST_7_DAYS;
        Sort.Direction direction = "DESC".equalsIgnoreCase(sortDirection)
                ? Sort.Direction.DESC
                : Sort.Direction.ASC;

        Sort.Order primary = switch (sortBy == null ? "" : sortBy.toLowerCase()) {
            case "days"  -> new Sort.Order(direction, weekly ? "averageDaysOnLot7d" : "averageDaysOnLot30d").nullsLast();
            case "sales" -> new Sort.Order(direction, weekly ? "soldLast7Days" : "soldLast30Days");
            case "price" -> new Sort.Order(direction, "avgPrice").nullsLast();
            case "model" -> new Sort.Order(direction, "id.normalizedModel");
            default      -> Sort.Order.desc(weekly ? "rankingScore7d" : "rankingScore30d");
        };
        return Sort.by(primary, Sort.Order.asc("id.normalizedModel"));
    }

    /**
     * Retorna o ranking paginado da janela {@code period}, com filtros e ordenação server-side.
     *
     * @param region        UF obrigatória (ex: "SP")
     * @param period        janela das métricas: últimos 30 ou 7 dias
     * @param city          cidade opcional
     * @param search        busca parcial por modelo
     * @param minDays       mínimo de dias médios no pátio (na janela)
     * @param maxDays       máximo de dias médios no pátio (na janela)
     * @param minPrice      preço médio mínimo
     * @param maxPrice      preço médio máximo
     * @param minSales      mínimo de vendas na janela
     * @param brand         marca/montadora (ex: HONDA)
     * @param minYear       ano mínimo do veículo (anúncios ativos)
     * @param maxYear       ano máximo do veículo (anúncios ativos)
     * @param sortBy        coluna de ordenação: days | sales | price | model (padrão: ranking score)
     * @param sortDirection ASC ou DESC
     * @param page          número da página (base 0)
     * @param size          itens por página
     */
    public RankingResponse getRanking(
            String region,
            PeriodType period,
            String city,
            String search,
            BigDecimal minDays,
            BigDecimal maxDays,
            BigDecimal minPrice,
            BigDecimal maxPrice,
            Integer minSales,
            String brand,
            Integer minYear,
            Integer maxYear,
            String sortBy,
            String sortDirection,
            int page,
            int size
    ) {
        /*
         * O Worker é responsável pelo cálculo das métricas por janela.
         * A API somente lê model_market_metrics.
         */
        boolean weekly = period == PeriodType.LAST_7_DAYS;
        String cleanSearch = (search != null && !search.trim().isEmpty()) ? escapeLike(search.trim()) : null;
        String cleanCity = (city != null && !city.trim().isEmpty()) ? city.trim() : null;
        String cleanBrand = (brand != null && !brand.trim().isEmpty()) ? escapeLike(brand.trim().toUpperCase()) : null;

        Page<ModelMarketMetric> metrics = metricRepository.findByFilters(
                region,
                weekly,
                cleanCity,
                cleanSearch,
                minDays,
                maxDays,
                minSales,
                minPrice,
                maxPrice,
                cleanBrand,
                minYear,
                maxYear,
                PageRequest.of(page, size, resolveSort(period, sortBy, sortDirection))
        );

        List<RankingItemResponse> content =
                IntStream.range(0, metrics.getContent().size())
                        .mapToObj(index -> {
                            ModelMarketMetric metric =
                                    metrics.getContent().get(index);

                            return new RankingItemResponse(
                                    ((long) page * size) + index + 1,
                                    metric.getId().getNormalizedModel(),
                                    weekly ? metric.getAverageDaysOnLot7d() : metric.getAverageDaysOnLot30d(),
                                    weekly ? metric.getSoldLast7Days() : metric.getSoldLast30Days(),
                                    metric.getAvgPrice()
                            );
                        })
                        .toList();

        return new RankingResponse(
                content,
                page,
                size,
                metrics.getTotalElements(),
                metrics.getTotalPages()
        );
    }

    public RankingDetailResponse getDetail(
            String region,
            String normalizedModel,
            PeriodType period
    ) {
        List<Listing> listings =
                listingRepository
                        .findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                                normalizedModel,
                                region,
                                ListingStatus.ACTIVE
                        );

        /*
         * O tempo médio de giro deve vir do read model do Worker.
         */
        ModelMarketMetric metric =
                metricRepository.findById(
                        new com.girorapido.api.ranking.entity.ModelMarketMetricId(
                                normalizedModel,
                                region
                        )
                ).orElse(null);

        // Modelo que só teve vendas na janela (sem anúncio ativo) aparece no ranking:
        // o detalhe responde com as métricas e a lista de anúncios vazia.
        if (listings.isEmpty() && metric == null) {
            throw new NoSuchElementException(
                    "No listings or metrics found for the requested model and region"
            );
        }

        BigDecimal avgPrice = listings.isEmpty()
                ? null
                : listings.stream()
                        .map(Listing::getPrice)
                        .reduce(BigDecimal.ZERO, BigDecimal::add)
                        .divide(
                                BigDecimal.valueOf(listings.size()),
                                2,
                                RoundingMode.HALF_UP
                        );

        BigDecimal minPrice =
                listings.stream()
                        .map(Listing::getPrice)
                        .min(BigDecimal::compareTo)
                        .orElse(null);

        BigDecimal maxPrice =
                listings.stream()
                        .map(Listing::getPrice)
                        .max(BigDecimal::compareTo)
                        .orElse(null);

        List<ListingSummaryResponse> listingResponses =
                listings.stream()
                        .map(listing ->
                                new ListingSummaryResponse(
                                        listing.getStore(),
                                        listing.getPrice(),
                                        listing.getMileage(),
                                        listing.getVehicleYear(),
                                        listing.getOriginalUrl(),
                                        listing.getVersion(),
                                        listing.getTransmission()
                                )
                        )
                        .toList();

        return new RankingDetailResponse(
                normalizedModel,
                metric == null
                        ? null
                        : period == PeriodType.LAST_7_DAYS
                        ? metric.getAverageDaysOnLot7d()
                        : metric.getAverageDaysOnLot30d(),
                avgPrice,
                minPrice,
                maxPrice,
                listings.size(),
                listingResponses
        );
    }

    /**
     * Retorna a lista de cidades distintas que possuem anúncios cadastrados para a UF informada.
     * Usado pelo endpoint {@code GET /ranking/cities?region=SP}.
     *
     * @param region UF obrigatória (ex: "SP")
     * @return lista ordenada alfabeticamente de cidades com dados
     */
    public List<String> getCities(String region) {
        return listingRepository.findDistinctCitiesByLocation(region);
    }

    /**
     * Marcas com métricas na UF informada, para popular o seletor de marca.
     * Usado pelo endpoint {@code GET /ranking/brands?region=SP}.
     */
    public List<String> getBrands(String region) {
        return metricRepository.findBrandsByLocation(region);
    }
}
