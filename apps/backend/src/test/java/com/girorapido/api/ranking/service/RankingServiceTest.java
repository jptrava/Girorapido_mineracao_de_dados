package com.girorapido.api.ranking.service;

import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.entity.Listing;
import com.girorapido.api.ranking.entity.ListingStatus;
import com.girorapido.api.ranking.entity.ModelMarketMetric;
import com.girorapido.api.ranking.entity.ModelMarketMetricId;
import com.girorapido.api.ranking.repository.ListingRepository;
import com.girorapido.api.ranking.repository.ModelMarketMetricRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/**
 * Testes unitários de {@link RankingService} com Mockito.
 *
 * <p>{@link ModelMarketMetric} e {@link Listing} têm construtores {@code protected},
 * por isso as fixtures são criadas via reflexão.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("RankingService – unitário")
class RankingServiceTest {

    @Mock ModelMarketMetricRepository metricRepository;
    @Mock ListingRepository           listingRepository;

    @InjectMocks RankingService rankingService;

    // ================================================================== //
    //  Helpers de fixture                                                  //
    // ================================================================== //

    private static ModelMarketMetric buildMetric(String model, String location, BigDecimal avgDays) {
        try {
            var id = new ModelMarketMetricId(model, location);

            var metricCtor = ModelMarketMetric.class.getDeclaredConstructor();
            metricCtor.setAccessible(true);
            var m = (ModelMarketMetric) metricCtor.newInstance();
            set(m, ModelMarketMetric.class, "id", id);
            set(m, ModelMarketMetric.class, "averageDaysOnLot30d", avgDays);
            set(m, ModelMarketMetric.class, "activeListingsCount", 5);
            set(m, ModelMarketMetric.class, "soldLast7Days", 1);
            set(m, ModelMarketMetric.class, "soldLast30Days", 3);
            set(m, ModelMarketMetric.class, "rankingScore30d", new BigDecimal("0.2"));
            set(m, ModelMarketMetric.class, "avgPrice", new BigDecimal("45000.00"));
            set(m, ModelMarketMetric.class, "updatedAt", Instant.now());
            return m;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    private static Listing buildListing(String model, String location, BigDecimal price,
                                        String store, Integer mileage, Integer year) {
        try {
            var ctor = Listing.class.getDeclaredConstructor();
            ctor.setAccessible(true);
            var l = (Listing) ctor.newInstance();
            set(l, Listing.class, "normalizedModel", model);
            set(l, Listing.class, "location", location);
            set(l, Listing.class, "price", price);
            set(l, Listing.class, "store", store);
            set(l, Listing.class, "mileage", mileage);
            set(l, Listing.class, "vehicleYear", year);
            set(l, Listing.class, "originalUrl", "https://example.com/" + model);
            set(l, Listing.class, "version", null);
            set(l, Listing.class, "transmission", null);
            set(l, Listing.class, "status", ListingStatus.ACTIVE);
            set(l, Listing.class, "ghost", false);
            set(l, Listing.class, "firstSeenAt", Instant.now());
            set(l, Listing.class, "lastSeenAt", Instant.now());
            return l;
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    private static void set(Object obj, Class<?> clazz, String field, Object value) throws Exception {
        var f = clazz.getDeclaredField(field);
        f.setAccessible(true);
        f.set(obj, value);
    }

    // ================================================================== //
    //  getRanking()                                                        //
    // ================================================================== //

    /** Stub de findByFilters para qualquer combinação de argumentos. */
    private void stubFilters(org.springframework.data.domain.Page<ModelMarketMetric> page) {
        when(metricRepository.findByFilters(any(), anyBoolean(), any(), any(), any(), any(), any(), any(), any(),
                any(), any(), any(), any())).thenReturn(page);
    }

    /** Pageable efetivamente enviado ao repositório. */
    private Pageable capturePageable() {
        var captor = ArgumentCaptor.forClass(Pageable.class);
        verify(metricRepository).findByFilters(any(), anyBoolean(), any(), any(), any(), any(), any(), any(), any(),
                any(), any(), any(), captor.capture());
        return captor.getValue();
    }

    private RankingResponse rank(PeriodType period, String sortBy, String sortDirection, int page, int size) {
        return rankingService.getRanking("SP", period, null, null, null, null, null, null, null, null, null, null,
                sortBy, sortDirection, page, size);
    }

    @Test
    @DisplayName("getRanking(): 30 dias lê média e volume da janela de 30d, com posição correta")
    void getRanking_last30Days_mapsWindowColumns() {
        var m1 = buildMetric("Honda Civic", "SP", new BigDecimal("8.50"));
        var m2 = buildMetric("VW Gol",      "SP", new BigDecimal("12.00"));
        stubFilters(new PageImpl<>(List.of(m1, m2), PageRequest.of(0, 20), 2));

        RankingResponse result = rank(PeriodType.LAST_30_DAYS, null, null, 0, 20);

        assertThat(result.content()).extracting(RankingItemResponse::position).containsExactly(1L, 2L);
        RankingItemResponse first = result.content().get(0);
        assertThat(first.brandModel()).isEqualTo("Honda Civic");
        assertThat(first.avgDaysOnMarket()).isEqualByComparingTo("8.50");
        assertThat(first.salesVolume()).isEqualTo(3);
        assertThat(first.avgPrice()).isEqualByComparingTo("45000.00");
        verify(metricRepository).findByFilters(eq("SP"), eq(false), any(), any(), any(), any(), any(), any(), any(),
                any(), any(), any(), any());
    }

    @Test
    @DisplayName("getRanking(): 7 dias lê média e volume da janela de 7d")
    void getRanking_last7Days_mapsWindowColumns() throws Exception {
        var m = buildMetric("Fiat Uno", "SP", new BigDecimal("9.00"));
        set(m, ModelMarketMetric.class, "averageDaysOnLot7d", new BigDecimal("4.00"));
        stubFilters(new PageImpl<>(List.of(m)));

        RankingItemResponse item = rank(PeriodType.LAST_7_DAYS, null, null, 0, 20).content().get(0);

        assertThat(item.avgDaysOnMarket()).isEqualByComparingTo("4.00");
        assertThat(item.salesVolume()).isEqualTo(1);
        verify(metricRepository).findByFilters(eq("SP"), eq(true), any(), any(), any(), any(), any(), any(), any(),
                any(), any(), any(), any());
    }

    @Test
    @DisplayName("getRanking(): modelo sem venda na janela tem média nula e volume 0")
    void getRanking_modelWithoutSales() throws Exception {
        var m = buildMetric("Kia Soul", "SP", null);
        set(m, ModelMarketMetric.class, "soldLast7Days", 0);
        stubFilters(new PageImpl<>(List.of(m)));

        RankingItemResponse item = rank(PeriodType.LAST_7_DAYS, null, null, 0, 20).content().get(0);

        assertThat(item.avgDaysOnMarket()).isNull();
        assertThat(item.salesVolume()).isZero();
    }

    @Test
    @DisplayName("getRanking(): posição é absoluta e paginação é repassada")
    void getRanking_absolutePositionAndPagination() {
        var m1 = buildMetric("Modelo A", "SP", new BigDecimal("1.00"));
        var m2 = buildMetric("Modelo B", "SP", new BigDecimal("2.00"));
        stubFilters(new PageImpl<>(List.of(m1, m2), PageRequest.of(1, 5), 7));

        RankingResponse result = rank(PeriodType.LAST_30_DAYS, null, null, 1, 5);

        assertThat(result.content()).extracting(RankingItemResponse::position).containsExactly(6L, 7L);
        assertThat(result.totalElements()).isEqualTo(7);
        assertThat(result.totalPages()).isEqualTo(2);
    }

    @Test
    @DisplayName("getRanking(): ordenação padrão é o ranking score da janela (DESC), desempate por modelo")
    void getRanking_defaultSortByWindowScore() {
        stubFilters(new PageImpl<>(Collections.emptyList()));

        rank(PeriodType.LAST_7_DAYS, null, null, 0, 20);

        List<Sort.Order> orders = capturePageable().getSort().toList();
        assertThat(orders).extracting(Sort.Order::getProperty).containsExactly("rankingScore7d", "id.normalizedModel");
        assertThat(orders.get(0).getDirection()).isEqualTo(Sort.Direction.DESC);
    }

    @Test
    @DisplayName("getRanking(): ordenar por dias usa a coluna da janela, com sem-venda no final")
    void getRanking_sortByDaysUsesWindowNullsLast() {
        stubFilters(new PageImpl<>(Collections.emptyList()));

        rank(PeriodType.LAST_30_DAYS, "days", "ASC", 0, 20);

        Sort.Order order = capturePageable().getSort().getOrderFor("averageDaysOnLot30d");
        assertThat(order).isNotNull();
        assertThat(order.getDirection()).isEqualTo(Sort.Direction.ASC);
        assertThat(order.getNullHandling()).isEqualTo(Sort.NullHandling.NULLS_LAST);
    }

    @Test
    @DisplayName("getRanking(): ordenar por vendas usa o volume da janela")
    void getRanking_sortBySalesUsesWindow() {
        stubFilters(new PageImpl<>(Collections.emptyList()));

        rank(PeriodType.LAST_7_DAYS, "sales", "DESC", 0, 20);

        Sort.Order order = capturePageable().getSort().getOrderFor("soldLast7Days");
        assertThat(order).isNotNull();
        assertThat(order.getDirection()).isEqualTo(Sort.Direction.DESC);
    }

    @Test
    @DisplayName("getRanking(): combina cidade, busca, dias, vendas, preço, marca e ano; normaliza texto")
    void getRanking_combinesMultipleFilters() {
        stubFilters(new PageImpl<>(Collections.emptyList()));

        rankingService.getRanking("SP", PeriodType.LAST_7_DAYS, " Campinas ", " civic ", new BigDecimal("1"),
                new BigDecimal("30"), new BigDecimal("50000"), new BigDecimal("80000"), 2, " honda ", 2018, 2024,
                null, null, 0, 20);

        verify(metricRepository).findByFilters(eq("SP"), eq(true), eq("Campinas"), eq("civic"),
                eq(new BigDecimal("1")), eq(new BigDecimal("30")), eq(2),
                eq(new BigDecimal("50000")), eq(new BigDecimal("80000")), eq("HONDA"), eq(2018), eq(2024), any());
    }

    @Test
    @DisplayName("getRanking(): textos em branco viram null")
    void getRanking_blankTextFiltersBecomeNull() {
        stubFilters(new PageImpl<>(Collections.emptyList()));

        rankingService.getRanking("SP", PeriodType.LAST_30_DAYS, "  ", "  ", null, null, null, null, null, "  ",
                null, null, null, null, 0, 20);

        verify(metricRepository).findByFilters(eq("SP"), eq(false), isNull(), isNull(), isNull(), isNull(), isNull(),
                isNull(), isNull(), isNull(), isNull(), isNull(), any());
    }

    // ================================================================== //
    //  getCities()                                                         //
    // ================================================================== //

    @Test
    @DisplayName("getCities(): retorna lista de cidades distintas da região ordenada alfabeticamente")
    void getCities_returnsDistinctCitiesSortedAlphabetically() {
        var expected = List.of("Campinas", "Ribeirão Preto", "São Paulo");
        when(listingRepository.findDistinctCitiesByLocation("SP")).thenReturn(expected);

        List<String> result = rankingService.getCities("SP");

        assertThat(result).containsExactly("Campinas", "Ribeirão Preto", "São Paulo");
        verify(listingRepository).findDistinctCitiesByLocation("SP");
    }

    @Test
    @DisplayName("getCities(): retorna lista vazia quando não há dados para a UF")
    void getCities_returnsEmptyListWhenNoData() {
        when(listingRepository.findDistinctCitiesByLocation("AC")).thenReturn(Collections.emptyList());

        List<String> result = rankingService.getCities("AC");

        assertThat(result).isEmpty();
    }

    // ================================================================== //
    //  getDetail()                                                         //
    // ================================================================== //

    @Test
    @DisplayName("getDetail(): calcula avgPrice, minPrice e maxPrice corretamente")
    void getDetail_calculatesPricesCorrectly() {
        List<Listing> listings = List.of(
                buildListing("Honda Civic", "SP", new BigDecimal("80000"), "Loja A", 30000, 2020),
                buildListing("Honda Civic", "SP", new BigDecimal("90000"), "Loja B", 20000, 2021),
                buildListing("Honda Civic", "SP", new BigDecimal("100000"), "Loja C", 10000, 2022)
        );
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                "Honda Civic", "SP", ListingStatus.ACTIVE)).thenReturn(listings);
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        RankingDetailResponse result = rankingService.getDetail("SP", "Honda Civic", PeriodType.LAST_30_DAYS);

        assertThat(result.avgPrice()).isEqualByComparingTo("90000.00");
        assertThat(result.minPrice()).isEqualByComparingTo("80000");
        assertThat(result.maxPrice()).isEqualByComparingTo("100000");
        assertThat(result.activeListingsCount()).isEqualTo(3);
    }

    @Test
    @DisplayName("getDetail(): mapeia listings para ListingSummaryResponse corretamente")
    void getDetail_mapsListingsToSummary() {
        Listing l = buildListing("VW Gol", "RJ", new BigDecimal("40000"), "Minha Loja", 50000, 2018);
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        RankingDetailResponse result = rankingService.getDetail("RJ", "VW Gol", PeriodType.LAST_30_DAYS);

        assertThat(result.listings()).hasSize(1);
        ListingSummaryResponse summary = result.listings().get(0);
        assertThat(summary.store()).isEqualTo("Minha Loja");
        assertThat(summary.price()).isEqualByComparingTo("40000");
        assertThat(summary.mileage()).isEqualTo(50000);
        assertThat(summary.vehicleYear()).isEqualTo(2018);
    }

    @Test
    @DisplayName("getDetail(): avgDaysOnMarket vem da métrica quando disponível")
    void getDetail_avgDaysFromMetricWhenAvailable() {
        Listing l = buildListing("Fiat Uno", "BH", new BigDecimal("30000"), "Loja", 0, 2019);
        ModelMarketMetric metric = buildMetric("Fiat Uno", "BH", new BigDecimal("7.50"));

        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(argThat(id -> id != null
                && "Fiat Uno".equals(id.getNormalizedModel())
                && "BH".equals(id.getLocation()))))
                .thenReturn(Optional.of(metric));

        RankingDetailResponse result = rankingService.getDetail("BH", "Fiat Uno", PeriodType.LAST_30_DAYS);

        assertThat(result.avgDaysOnMarket()).isEqualByComparingTo("7.50");
    }

    @Test
    @DisplayName("getDetail(): avgDaysOnMarket usa a janela de 7 dias quando pedida")
    void getDetail_avgDaysFromWeeklyWindow() throws Exception {
        Listing l = buildListing("Fiat Uno", "BH", new BigDecimal("30000"), "Loja", 0, 2019);
        ModelMarketMetric metric = buildMetric("Fiat Uno", "BH", new BigDecimal("7.50"));
        set(metric, ModelMarketMetric.class, "averageDaysOnLot7d", new BigDecimal("3.25"));

        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(any())).thenReturn(Optional.of(metric));

        RankingDetailResponse result = rankingService.getDetail("BH", "Fiat Uno", PeriodType.LAST_7_DAYS);

        assertThat(result.avgDaysOnMarket()).isEqualByComparingTo("3.25");
    }

    @Test
    @DisplayName("getDetail(): avgDaysOnMarket é null quando métrica não existe")
    void getDetail_avgDaysNullWhenNoMetric() {
        Listing l = buildListing("Chevrolet Onix", "SP", new BigDecimal("55000"), "X", 0, 2022);
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        RankingDetailResponse result = rankingService.getDetail("SP", "Chevrolet Onix", PeriodType.LAST_30_DAYS);

        assertThat(result.avgDaysOnMarket()).isNull();
    }

    @Test
    @DisplayName("getDetail(): lança NoSuchElementException (404) sem listings nem métrica")
    void getDetail_throwsWhenNoListingsAndNoMetric() {
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(Collections.emptyList());
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        assertThatThrownBy(() -> rankingService.getDetail("SP", "Modelo Inexistente", PeriodType.LAST_30_DAYS))
                .isInstanceOf(java.util.NoSuchElementException.class);
    }

    @Test
    @DisplayName("getDetail(): modelo só com vendas na janela (sem ativos) retorna métricas e lista vazia")
    void getDetail_soldOnlyModelReturnsMetricWithoutListings() {
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(Collections.emptyList());
        when(metricRepository.findById(any()))
                .thenReturn(Optional.of(buildMetric("Kia Soul", "SP", new BigDecimal("11.00"))));

        RankingDetailResponse result = rankingService.getDetail("SP", "Kia Soul", PeriodType.LAST_30_DAYS);

        assertThat(result.avgDaysOnMarket()).isEqualByComparingTo("11.00");
        assertThat(result.listings()).isEmpty();
        assertThat(result.activeListingsCount()).isZero();
        assertThat(result.avgPrice()).isNull();
        assertThat(result.minPrice()).isNull();
    }

    @Test
    @DisplayName("escapeLike(): % _ e \\ viram literais")
    void escapeLike_escapesWildcards() {
        assertThat(RankingService.escapeLike("50%_a\\b")).isEqualTo("50\\%\\_a\\\\b");
    }

    @Test
    @DisplayName("getDetail(): brandModel no response é o normalizedModel passado como parâmetro")
    void getDetail_brandModelMatchesParameter() {
        Listing l = buildListing("Toyota Corolla", "SP", new BigDecimal("100000"), "Y", 0, 2023);
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        RankingDetailResponse result = rankingService.getDetail("SP", "Toyota Corolla", PeriodType.LAST_30_DAYS);

        assertThat(result.brandModel()).isEqualTo("Toyota Corolla");
    }

    @Test
    @DisplayName("getBrands(): delega para o repositório")
    void getBrands_delegates() {
        when(metricRepository.findBrandsByLocation("SP")).thenReturn(List.of("FIAT", "HONDA"));

        assertThat(rankingService.getBrands("SP")).containsExactly("FIAT", "HONDA");
    }
}
