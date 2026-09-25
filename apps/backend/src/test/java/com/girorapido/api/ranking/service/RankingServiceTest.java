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
            set(m, ModelMarketMetric.class, "averageDaysOnLot", avgDays);
            set(m, ModelMarketMetric.class, "activeListingsCount", 5);
            set(m, ModelMarketMetric.class, "soldLast7Days", 1);
            set(m, ModelMarketMetric.class, "soldLast30Days", 3);
            set(m, ModelMarketMetric.class, "rankingScore", new BigDecimal("1.8"));
            set(m, ModelMarketMetric.class, "sampleSize", 3);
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

    @Test
    @DisplayName("getRanking(): mapeia métricas para RankingItemResponse com posição correta")
    void getRanking_mapsMetricsWithCorrectPosition() {
        var m1 = buildMetric("Honda Civic", "SP", new BigDecimal("8.50"));
        var m2 = buildMetric("VW Gol",      "SP", new BigDecimal("12.00"));
        var page = new PageImpl<>(List.of(m1, m2), PageRequest.of(0, 20), 2);

        when(metricRepository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                eq("SP"), any())).thenReturn(page);

        RankingResponse result = rankingService.getRanking("SP", PeriodType.CURRENT, 0, 20);

        assertThat(result.content()).hasSize(2);
        assertThat(result.content().get(0).position()).isEqualTo(1);
        assertThat(result.content().get(0).brandModel()).isEqualTo("Honda Civic");
        assertThat(result.content().get(0).avgDaysOnMarket()).isEqualByComparingTo("8.50");
        assertThat(result.content().get(1).position()).isEqualTo(2);
        assertThat(result.content().get(1).brandModel()).isEqualTo("VW Gol");
    }

    @Test
    @DisplayName("getRanking(): sampleSize e avgPrice são lidos da métrica")
    void getRanking_sampleSizeAndAvgPriceFromMetric() {
        var m = buildMetric("Fiat Uno", "RJ", new BigDecimal("5.00"));
        var page = new PageImpl<>(List.of(m), PageRequest.of(0, 20), 1);

        when(metricRepository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                any(), any())).thenReturn(page);

        RankingItemResponse item = rankingService.getRanking("RJ", PeriodType.CURRENT, 0, 20).content().get(0);

        assertThat(item.sampleSize()).isEqualTo(3);
        assertThat(item.avgPrice()).isEqualByComparingTo("45000.00");
    }

    @Test
    @DisplayName("getRanking(): retorna paginação correta na RankingResponse")
    void getRanking_returnsPaginationMetadata() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList(), PageRequest.of(0, 10), 42L);
        when(metricRepository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                any(), any())).thenReturn(page);

        RankingResponse result = rankingService.getRanking("SP", PeriodType.CURRENT, 0, 10);

        assertThat(result.page()).isEqualTo(0);
        assertThat(result.size()).isEqualTo(10);
        assertThat(result.totalElements()).isEqualTo(42L);
        assertThat(result.totalPages()).isEqualTo(5); // 42 / 10 = 5 (ceil)
    }

    @Test
    @DisplayName("getRanking(): posição é absoluta, não reinicia em páginas subsequentes")
    void getRanking_absolutePositionInPage2() {
        // página 1 (0-indexed), size=5 → posições 6,7
        var m1 = buildMetric("Modelo A", "SP", new BigDecimal("1.00"));
        var m2 = buildMetric("Modelo B", "SP", new BigDecimal("2.00"));
        var page = new PageImpl<>(List.of(m1, m2), PageRequest.of(1, 5), 7L);

        when(metricRepository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                any(), any())).thenReturn(page);

        RankingResponse result = rankingService.getRanking("SP", PeriodType.CURRENT, 1, 5);

        assertThat(result.content().get(0).position()).isEqualTo(6);
        assertThat(result.content().get(1).position()).isEqualTo(7);
    }

    @Test
    @DisplayName("getRanking(): lista vazia quando não há métricas para a região")
    void getRanking_emptyContentForUnknownRegion() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        when(metricRepository.findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(
                any(), any())).thenReturn(page);

        RankingResponse result = rankingService.getRanking("Roraima", PeriodType.CURRENT, 0, 20);

        assertThat(result.content()).isEmpty();
    }

    @Test
    @DisplayName("getRanking(): usa query filtrada quando city é fornecida")
    void getRanking_usesFilteredQueryWhenCityPresent() {
        var m1 = buildMetric("Honda Civic", "SP", new BigDecimal("8.50"));
        var page = new PageImpl<>(List.of(m1), PageRequest.of(0, 20), 1);

        when(metricRepository.findByFilters(eq("SP"), eq("São Paulo"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), any()))
                .thenReturn(page);

        RankingResponse result = rankingService.getRanking(
                "SP", PeriodType.CURRENT, "São Paulo", null, null, null, null, null, null, null, null, 0, 20);

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().get(0).brandModel()).isEqualTo("Honda Civic");
        verify(metricRepository).findByFilters(eq("SP"), eq("São Paulo"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), any());
        verify(metricRepository, never())
                .findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(any(), any());
    }

    @Test
    @DisplayName("getRanking(): usa query filtrada quando search é fornecido")
    void getRanking_usesFilteredQueryWhenSearchPresent() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList(), PageRequest.of(0, 20), 0);
        when(metricRepository.findByFilters(eq("SP"), isNull(), eq("CIVIC"), isNull(), isNull(), isNull(), isNull(), isNull(), any()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, "CIVIC", null, null, null, null, null, null, null, 0, 20);

        verify(metricRepository).findByFilters(eq("SP"), isNull(), eq("CIVIC"), isNull(), isNull(), isNull(), isNull(), isNull(), any());
        verify(metricRepository, never())
                .findByIdLocationAndAverageDaysOnLotIsNotNullOrderByAverageDaysOnLotAsc(any(), any());
    }

    @Test
    @DisplayName("getRanking(): usa query filtrada quando minDays é fornecido")
    void getRanking_usesFilteredQueryWhenMinDaysPresent() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        when(metricRepository.findByFilters(eq("SP"), isNull(), isNull(), eq(new BigDecimal("5")), isNull(), isNull(), isNull(), isNull(), any()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, null, new BigDecimal("5"), null, null, null, null, null, null, 0, 20);

        verify(metricRepository).findByFilters(eq("SP"), isNull(), isNull(), eq(new BigDecimal("5")), isNull(), isNull(), isNull(), isNull(), any());
    }

    @Test
    @DisplayName("getRanking(): filtra por minOffers quando fornecido")
    void getRanking_usesFilteredQueryWhenMinOffersPresent() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        when(metricRepository.findByFilters(eq("SP"), isNull(), isNull(), isNull(), isNull(), eq(5), isNull(), isNull(), any()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, null, null, null, null, null, 5, null, null, 0, 20);

        verify(metricRepository).findByFilters(eq("SP"), isNull(), isNull(), isNull(), isNull(), eq(5), isNull(), isNull(), any());
    }

    @Test
    @DisplayName("getRanking(): aplica ordenação por preço DESC no Pageable")
    void getRanking_sortsByPriceDesc() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        var captor = ArgumentCaptor.forClass(Pageable.class);
        when(metricRepository.findByFilters(eq("SP"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), captor.capture()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, null, null, null, null, null, null, "price", "DESC", 0, 20);

        Pageable pageable = captor.getValue();
        Sort.Order order = pageable.getSort().getOrderFor("avgPrice");
        assertThat(order).isNotNull();
        assertThat(order.getDirection()).isEqualTo(Sort.Direction.DESC);
    }

    @Test
    @DisplayName("getRanking(): aplica ordenação por ofertas (sampleSize) ASC no Pageable")
    void getRanking_sortsByOffersAsc() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        var captor = ArgumentCaptor.forClass(Pageable.class);
        when(metricRepository.findByFilters(eq("SP"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), captor.capture()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, null, null, null, null, null, null, "offers", "ASC", 0, 20);

        Pageable pageable = captor.getValue();
        Sort.Order order = pageable.getSort().getOrderFor("sampleSize");
        assertThat(order).isNotNull();
        assertThat(order.getDirection()).isEqualTo(Sort.Direction.ASC);
    }

    @Test
    @DisplayName("getRanking(): aplica ordenação por modelo (id.normalizedModel) ASC no Pageable")
    void getRanking_sortsByModelAsc() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        var captor = ArgumentCaptor.forClass(Pageable.class);
        when(metricRepository.findByFilters(eq("SP"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), captor.capture()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, null, null, null, null, null, null, "model", "ASC", 0, 20);

        Pageable pageable = captor.getValue();
        Sort.Order order = pageable.getSort().getOrderFor("id.normalizedModel");
        assertThat(order).isNotNull();
        assertThat(order.getDirection()).isEqualTo(Sort.Direction.ASC);
    }

    @Test
    @DisplayName("getRanking(): aplica ordenação por dias DESC no Pageable")
    void getRanking_sortsByDaysDesc() {
        var page = new PageImpl<ModelMarketMetric>(Collections.emptyList());
        var captor = ArgumentCaptor.forClass(Pageable.class);
        when(metricRepository.findByFilters(eq("SP"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), captor.capture()))
                .thenReturn(page);

        rankingService.getRanking("SP", PeriodType.CURRENT, null, null, null, null, null, null, null, "days", "DESC", 0, 20);

        Pageable pageable = captor.getValue();
        Sort.Order order = pageable.getSort().getOrderFor("averageDaysOnLot");
        assertThat(order).isNotNull();
        assertThat(order.getDirection()).isEqualTo(Sort.Direction.DESC);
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

        RankingDetailResponse result = rankingService.getDetail("SP", "Honda Civic");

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

        RankingDetailResponse result = rankingService.getDetail("RJ", "VW Gol");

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

        RankingDetailResponse result = rankingService.getDetail("BH", "Fiat Uno");

        assertThat(result.avgDaysOnMarket()).isEqualByComparingTo("7.50");
    }

    @Test
    @DisplayName("getDetail(): avgDaysOnMarket é null quando métrica não existe")
    void getDetail_avgDaysNullWhenNoMetric() {
        Listing l = buildListing("Chevrolet Onix", "SP", new BigDecimal("55000"), "X", 0, 2022);
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        RankingDetailResponse result = rankingService.getDetail("SP", "Chevrolet Onix");

        assertThat(result.avgDaysOnMarket()).isNull();
    }

    @Test
    @DisplayName("getDetail(): lança IllegalArgumentException quando não há listings ativos")
    void getDetail_throwsWhenNoActiveListings() {
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(Collections.emptyList());

        assertThatThrownBy(() -> rankingService.getDetail("SP", "Modelo Inexistente"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("No active listings");
    }

    @Test
    @DisplayName("getDetail(): brandModel no response é o normalizedModel passado como parâmetro")
    void getDetail_brandModelMatchesParameter() {
        Listing l = buildListing("Toyota Corolla", "SP", new BigDecimal("100000"), "Y", 0, 2023);
        when(listingRepository.findByNormalizedModelAndLocationAndStatusAndGhostFalseOrderByPriceAsc(
                any(), any(), any())).thenReturn(List.of(l));
        when(metricRepository.findById(any())).thenReturn(Optional.empty());

        RankingDetailResponse result = rankingService.getDetail("SP", "Toyota Corolla");

        assertThat(result.brandModel()).isEqualTo("Toyota Corolla");
    }
}
