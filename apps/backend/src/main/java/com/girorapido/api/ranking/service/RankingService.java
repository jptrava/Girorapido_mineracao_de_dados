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

    /**
     * Converte o parâmetro {@code sortBy} do frontend para o nome real do campo na entidade.
     * Valores aceitos: {@code days} (padrão), {@code price}, {@code offers}, {@code model}.
     */
    private String resolveSort(String sortBy) {
        if (sortBy == null) return "averageDaysOnLot";
        return switch (sortBy.toLowerCase()) {
            case "price"  -> "avgPrice";
            case "offers" -> "sampleSize";
            case "model"  -> "id.normalizedModel";
            default       -> "averageDaysOnLot";
        };
    }

    /**
     * Retorna o ranking paginado com filtros e ordenação server-side opcionais.
     *
     * <p>Quando nenhum filtro opcional está presente, cai na query original (mais rápida).
     * Caso contrário, usa a query filtrada com Sort dinâmico via {@link Pageable}.
     *
     * @param region        UF obrigatória (ex: "SP")
     * @param period        período das métricas (sem efeito real no schema atual)
     * @param city          cidade opcional
     * @param search        busca parcial por modelo
     * @param minDays       mínimo de dias médios no pátio
     * @param maxDays       máximo de dias médios no pátio
     * @param minPrice      preço médio mínimo
     * @param maxPrice      preço médio máximo
     * @param minOffers     quantidade mínima de anúncios (sampleSize)
     * @param sortBy        coluna de ordenação: days | price | offers | model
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
            Integer minOffers,
            String sortBy,
            String sortDirection,
            int page,
            int size
    ) {
        /*
         * O Worker é responsável pelo cálculo das métricas.
         * A API somente lê model_market_metrics.
         *
         * Estratégia de roteamento:
         * - Sem filtros: query simples ordenada por averageDaysOnLot ASC (mais rápida, sem subquery)
         * - Com filtros: query filtrada com Sort dinâmico via Pageable
         */
        String cleanSearch = (search != null && !search.trim().isEmpty()) ? search.trim() : null;
        String cleanCity = (city != null && !city.trim().isEmpty()) ? city.trim() : null;

        boolean hasFilters = cleanCity != null || cleanSearch != null
                || minDays != null || maxDays != null
                || minPrice != null || maxPrice != null
                || minOffers != null
                || (sortBy != null && !sortBy.equalsIgnoreCase("days"))
                || (sortDirection != null && sortDirection.equalsIgnoreCase("DESC"));

        Sort.Direction direction = "DESC".equalsIgnoreCase(sortDirection)
                ? Sort.Direction.DESC
                : Sort.Direction.ASC;
        String sortField = resolveSort(sortBy);

        Page<ModelMarketMetric> metrics;

        if (hasFilters) {
            metrics = metricRepository.findByFilters(
                    region,
                    cleanCity,
                    cleanSearch,
                    minDays,
                    maxDays,
                    minOffers,
                    minPrice,
                    maxPrice,
                    PageRequest.of(page, size, Sort.by(direction, sortField))
            );
        } else {
            metrics = metricRepository
                    .findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                            region,
                            PageRequest.of(page, size)
                    );
        }

        List<RankingItemResponse> content =
                IntStream.range(0, metrics.getContent().size())
                        .mapToObj(index -> {
                            ModelMarketMetric metric =
                                    metrics.getContent().get(index);

                            return new RankingItemResponse(
                                    ((long) page * size) + index + 1,
                                    metric.getId().getNormalizedModel(),
                                    metric.getAverageDaysOnLot(),
                                    metric.getSampleSize(),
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

    /**
     * Retrocompatibilidade — assinatura original sem filtros opcionais.
     * Mantida para não quebrar testes unitários existentes.
     */
    public RankingResponse getRanking(
            String region,
            PeriodType period,
            int page,
            int size
    ) {
        return getRanking(region, period, null, null, null, null, null, null, null, null, null, page, size);
    }

    public RankingDetailResponse getDetail(
            String region,
            String normalizedModel
    ) {
        List<Listing> listings =
                listingRepository
                        .findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                                normalizedModel,
                                region,
                                ListingStatus.ACTIVE
                        );

        if (listings.isEmpty()) {
            throw new IllegalArgumentException(
                    "No active listings found for the requested model and region"
            );
        }

        BigDecimal avgPrice =
                listings.stream()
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
                                        listing.getOriginalUrl()
                                )
                        )
                        .toList();

        /*
         * O tempo médio de giro e a quantidade de anúncios
         * da métrica devem vir do read model do Worker.
         */
        ModelMarketMetric metric =
                metricRepository.findById(
                        new com.girorapido.api.ranking.entity.ModelMarketMetricId(
                                normalizedModel,
                                region
                        )
                ).orElse(null);

        return new RankingDetailResponse(
                normalizedModel,
                metric != null
                        ? metric.getAverageDaysOnLot()
                        : null,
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
}