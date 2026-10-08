package com.girorapido.api.ranking.controller;

import com.girorapido.api.config.GlobalExceptionHandler;
import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.service.RankingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("RankingController — unitário")
class RankingControllerTest {

    @Mock private RankingService rankingService;
    @InjectMocks private RankingController controller;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
<<<<<<< HEAD
        mockMvc = MockMvcBuilders.standaloneSetup(rankingController).build();
    }

    // ================================================================== //
    //  GET /ranking                                                        //
    // ================================================================== //

    @Test
    @DisplayName("getRanking(): chamada direta ao método delega para o RankingService com filtros nulos")
    void getRanking_directMethodCall() {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);
        when(rankingService.getRanking("SP", PeriodType.LAST_30_DAYS, null, null, null, null, null, null, null, null, null, null, null, null, 0, 20))
                .thenReturn(response);

        RankingResponse result = rankingController.getRanking(
                "SP", PeriodType.LAST_30_DAYS, null, null, null, null, null, null, null, null, null, null, null, null, 0, 20);

        assertThat(result).isSameAs(response);
        verify(rankingService).getRanking("SP", PeriodType.LAST_30_DAYS, null, null, null, null, null, null, null, null, null, null, null, null, 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: retorna 200 OK com valores padrão de paginação e período")
    void getRanking_viaMockMvc_defaultParameters() throws Exception {
        var items = List.of(
                new RankingItemResponse(1L, "Honda Civic", new BigDecimal("8.50"), null, null)
        );
        var response = new RankingResponse(items, 0, 20, 1, 1);

        when(rankingService.getRanking(eq("São Paulo"), any(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "São Paulo"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.content[0].position").value(1))
                .andExpect(jsonPath("$.content[0].brandModel").value("Honda Civic"))
                .andExpect(jsonPath("$.content[0].avgDaysOnMarket").value(8.50));
    }

    @Test
    @DisplayName("GET /ranking: repassa parâmetros customizados de período, página e tamanho")
    void getRanking_viaMockMvc_customParameters() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 2, 10, 50, 5);

        when(rankingService.getRanking(eq("RJ"), eq(PeriodType.LAST_7_DAYS), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), eq(2), eq(10)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "RJ")
                        .param("period", "LAST_7_DAYS")
                        .param("page", "2")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.size").value(10));
    }

    @Test
    @DisplayName("GET /ranking: filtra por city quando o param city é fornecido")
    void getRanking_viaMockMvc_withCityFilter() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);

        when(rankingService.getRanking(eq("SP"), any(), eq("São Paulo"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("city", "São Paulo"))
                .andExpect(status().isOk());

        verify(rankingService).getRanking("SP", PeriodType.LAST_30_DAYS, "São Paulo", null, null, null, null, null, null, null, null, null, null, null, 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: filtra por search quando o param search é fornecido")
    void getRanking_viaMockMvc_withSearchFilter() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);

        when(rankingService.getRanking(eq("SP"), any(), isNull(), eq("CIVIC"), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("search", "CIVIC"))
                .andExpect(status().isOk());

        verify(rankingService).getRanking("SP", PeriodType.LAST_30_DAYS, null, "CIVIC", null, null, null, null, null, null, null, null, null, null, 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: filtra por faixa de preço (minPrice e maxPrice)")
    void getRanking_viaMockMvc_withPriceRange() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);

        when(rankingService.getRanking(eq("SP"), any(), isNull(), isNull(), isNull(), isNull(),
                eq(new BigDecimal("30000")), eq(new BigDecimal("150000")), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("minPrice", "30000")
                        .param("maxPrice", "150000"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET /ranking: filtra por mínimo de vendas na janela (minSales)")
    void getRanking_viaMockMvc_withMinOffers() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);

        when(rankingService.getRanking(eq("SP"), any(), isNull(), isNull(), isNull(), isNull(),
                isNull(), isNull(), eq(5), isNull(), isNull(), isNull(), isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("minSales", "5"))
                .andExpect(status().isOk());

        verify(rankingService).getRanking("SP", PeriodType.LAST_30_DAYS, null, null, null, null, null, null, 5, null, null, null, null, null, 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: ordena por coluna customizada e direção (sortBy e sortDirection)")
    void getRanking_viaMockMvc_withSorting() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);

        when(rankingService.getRanking(eq("SP"), any(), isNull(), isNull(), isNull(), isNull(),
                isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), eq("price"), eq("DESC"), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("sortBy", "price")
                        .param("sortDirection", "DESC"))
                .andExpect(status().isOk());

        verify(rankingService).getRanking("SP", PeriodType.LAST_30_DAYS, null, null, null, null, null, null, null, null, null, null, "price", "DESC", 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: aceita todos os filtros e ordenação combinados conforme contrato")
    void getRanking_viaMockMvc_allFiltersAndSortingCombined() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);

        when(rankingService.getRanking(
                eq("SP"),
                eq(PeriodType.LAST_30_DAYS),
                eq("Campinas"),
                eq("civic"),
                eq(new BigDecimal("0")),
                eq(new BigDecimal("15")),
                isNull(),
                eq(new BigDecimal("80000")),
                eq(5), isNull(), isNull(), isNull(),
                eq("days"),
                eq("ASC"),
                eq(0),
                eq(20)
        )).thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("city", "Campinas")
                        .param("search", "civic")
                        .param("minDays", "0")
                        .param("maxDays", "15")
                        .param("maxPrice", "80000")
                        .param("minSales", "5")
                        .param("sortBy", "days")
                        .param("sortDirection", "ASC")
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isOk());

        verify(rankingService).getRanking(
                "SP",
                PeriodType.LAST_30_DAYS,
                "Campinas",
                "civic",
                new BigDecimal("0"),
                new BigDecimal("15"),
                null,
                new BigDecimal("80000"),
                5, null, null, null,
                "days",
                "ASC",
                0,
                20
        );
    }

    @Test
    @DisplayName("GET /ranking: retorna 400 Bad Request se o parâmetro region for omitido")
    void getRanking_viaMockMvc_missingRegion() throws Exception {
        mockMvc.perform(get("/ranking"))
                .andExpect(status().isBadRequest());
    }

    // ================================================================== //
    //  GET /ranking/cities                                                 //
    // ================================================================== //

    @Test
    @DisplayName("GET /ranking/cities: retorna lista de cidades distintas da região")
    void getCities_viaMockMvc_returnsSortedCities() throws Exception {
        var cities = List.of("Campinas", "Ribeirão Preto", "São Paulo");
        when(rankingService.getCities("SP")).thenReturn(cities);

        mockMvc.perform(get("/ranking/cities").param("region", "SP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("Campinas"))
                .andExpect(jsonPath("$[1]").value("Ribeirão Preto"))
                .andExpect(jsonPath("$[2]").value("São Paulo"));

        verify(rankingService).getCities("SP");
    }

    @Test
    @DisplayName("GET /ranking/cities: retorna lista vazia quando não há dados para a região")
    void getCities_viaMockMvc_emptyWhenNoData() throws Exception {
        when(rankingService.getCities("AC")).thenReturn(Collections.emptyList());

        mockMvc.perform(get("/ranking/cities").param("region", "AC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isEmpty());
    }

    @Test
    @DisplayName("GET /ranking/cities: retorna 400 Bad Request se o param region for omitido")
    void getCities_viaMockMvc_missingRegion() throws Exception {
        mockMvc.perform(get("/ranking/cities"))
                .andExpect(status().isBadRequest());
    }

    // ================================================================== //
    //  GET /ranking/details                                                //
    // ================================================================== //

    @Test
    @DisplayName("getRankingDetail(): chamada direta ao método delega para o RankingService")
    void getRankingDetail_directMethodCall() {
        var detailResponse = new RankingDetailResponse(
                "Honda Civic", new BigDecimal("8.50"), new BigDecimal("90000.00"),
                new BigDecimal("80000.00"), new BigDecimal("100000.00"), 5, Collections.emptyList()
        );
        when(rankingService.getDetail("SP", "Honda Civic", PeriodType.LAST_30_DAYS)).thenReturn(detailResponse);

        RankingDetailResponse result = rankingController.getRankingDetail("SP", "Honda Civic", PeriodType.LAST_30_DAYS);

        assertThat(result).isSameAs(detailResponse);
        verify(rankingService).getDetail("SP", "Honda Civic", PeriodType.LAST_30_DAYS);
    }

    @Test
    @DisplayName("GET /ranking/details: retorna 200 OK com detalhes do modelo e listagens")
    void getRankingDetail_viaMockMvc() throws Exception {
        var listings = List.of(
                new ListingSummaryResponse("Loja Carros", new BigDecimal("90000.00"), 25000, 2021, "https://url.com/1", "2.0 XEi", "AUTOMATIC")
        );
        var detailResponse = new RankingDetailResponse(
                "Toyota Corolla", new BigDecimal("9.20"), new BigDecimal("90000.00"),
                new BigDecimal("85000.00"), new BigDecimal("95000.00"), 1, listings
        );

        when(rankingService.getDetail("SP", "Toyota Corolla", PeriodType.LAST_30_DAYS)).thenReturn(detailResponse);

        mockMvc.perform(get("/ranking/details")
                        .param("region", "SP")
                        .param("model", "Toyota Corolla"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.brandModel").value("Toyota Corolla"))
                .andExpect(jsonPath("$.avgDaysOnMarket").value(9.20))
                .andExpect(jsonPath("$.avgPrice").value(90000.00))
                .andExpect(jsonPath("$.minPrice").value(85000.00))
                .andExpect(jsonPath("$.maxPrice").value(95000.00))
                .andExpect(jsonPath("$.activeListingsCount").value(1))
                .andExpect(jsonPath("$.listings[0].store").value("Loja Carros"))
                .andExpect(jsonPath("$.listings[0].mileage").value(25000))
                .andExpect(jsonPath("$.listings[0].vehicleYear").value(2021))
                .andExpect(jsonPath("$.listings[0].version").value("2.0 XEi"))
                .andExpect(jsonPath("$.listings[0].transmission").value("AUTOMATIC"));

        verify(rankingService).getDetail("SP", "Toyota Corolla", PeriodType.LAST_30_DAYS);
    }

    @Test
    @DisplayName("GET /ranking/details: retorna 400 Bad Request se region ou model for omitido")
    void getRankingDetail_viaMockMvc_missingParameters() throws Exception {
        mockMvc.perform(get("/ranking/details")
                        .param("region", "SP"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/ranking/details")
                        .param("model", "Honda Civic"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("GET /ranking: repassa brand, minYear e maxYear junto com os demais filtros")
    void getRanking_viaMockMvc_withBrandAndYearFilters() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);
        when(rankingService.getRanking(eq("SP"), any(), eq("Campinas"), isNull(), isNull(), isNull(),
                eq(new BigDecimal("50000")), isNull(), isNull(), eq("HONDA"), eq(2018), eq(2024),
                isNull(), isNull(), eq(0), eq(20)))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .param("city", "Campinas")
                        .param("minPrice", "50000")
                        .param("brand", "HONDA")
                        .param("minYear", "2018")
                        .param("maxYear", "2024"))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("GET /ranking/brands: retorna marcas da região")
    void getBrands_viaMockMvc() throws Exception {
        when(rankingService.getBrands("SP")).thenReturn(List.of("FIAT", "HONDA"));

        mockMvc.perform(get("/ranking/brands").param("region", "SP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("FIAT"))
                .andExpect(jsonPath("$[1]").value("HONDA"));
    }

    @Test
    @DisplayName("GET /ranking: período antigo (CURRENT) ou parâmetro inválido retornam 400, não 500")
    void getRanking_invalidParams_returnBadRequest() throws Exception {
        MockMvc withAdvice = MockMvcBuilders.standaloneSetup(rankingController)
                .setControllerAdvice(new com.girorapido.api.config.GlobalExceptionHandler())
=======
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
>>>>>>> d45bcf609d57307bc75e165130ecdf1e82de9c31
                .build();
    }

    @Test
    @DisplayName("GET /ranking: query params viram RankingFilters; paginação padrão 0/20")
    void ranking_bindsFilters() throws Exception {
        when(rankingService.getRanking(any(), any(), any(), anyInt(), anyInt())).thenReturn(new RankingResponse(
                List.of(new RankingItemResponse(1, "VOLKSWAGEN GOL", "VOLKSWAGEN", 2017, new BigDecimal("10.00"),
                        new BigDecimal("38000.00"), 32, 23, 11, new BigDecimal("22.00"), new BigDecimal("1.6020"))),
                0, 20, 1, 1));

        mockMvc.perform(get("/ranking")
                        .param("region", "SP").param("city", "Campinas").param("period", "LAST_7_DAYS")
                        .param("level", "model").param("brand", "VOLKSWAGEN").param("minPrice", "30000")
                        .param("minSales", "5").param("sortBy", "days"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].normalizedModel").value("VOLKSWAGEN GOL"))
                .andExpect(jsonPath("$.content[0].vehicleYear").value(2017))
                .andExpect(jsonPath("$.content[0].newCount").value(23));

        ArgumentCaptor<RankingFilters> captor = ArgumentCaptor.forClass(RankingFilters.class);
        verify(rankingService).getRanking(captor.capture(), eq("days"), isNull(), eq(0), eq(20));
        RankingFilters f = captor.getValue();
        assertThat(f.region()).isEqualTo("SP");
        assertThat(f.city()).isEqualTo("Campinas");
        assertThat(f.period()).isEqualTo(PeriodType.LAST_7_DAYS);
        assertThat(f.level()).isEqualTo("model");
        assertThat(f.minPrice()).isEqualByComparingTo("30000");
        assertThat(f.minSales()).isEqualTo(5);
    }

    @Test
    @DisplayName("GET /ranking: período inválido → 400 com o nome do parâmetro")
    void ranking_invalidPeriod() throws Exception {
        mockMvc.perform(get("/ranking").param("region", "SP").param("period", "CURRENT"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid value for parameter 'period'"));
    }

    @Test
    @DisplayName("validação do service (UF, size...) → 400")
    void ranking_serviceValidation() throws Exception {
        when(rankingService.getRanking(any(), any(), any(), anyInt(), anyInt()))
                .thenThrow(new IllegalArgumentException("size deve estar entre 1 e 100"));

        mockMvc.perform(get("/ranking").param("region", "SP").param("size", "500"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("size deve estar entre 1 e 100"));
    }

    @Test
    @DisplayName("GET /ranking/overview delega com os mesmos filtros")
    void overview() throws Exception {
        when(rankingService.getOverview(any())).thenReturn(new RankingOverviewResponse(
                1, 2, 3, 4, new BigDecimal("12.50"), null, null, List.of()));

        mockMvc.perform(get("/ranking/overview").param("region", "SP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weightedAvgDaysOnLot").value(12.5))
                .andExpect(jsonPath("$.matrix").isArray());
    }

    @Test
    @DisplayName("GET /ranking/details: year obrigatório; linha inexistente → 404")
    void details() throws Exception {
        mockMvc.perform(get("/ranking/details").param("region", "SP").param("model", "HONDA CIVIC"))
                .andExpect(status().isBadRequest());

        when(rankingService.getDetail("SP", "HONDA CIVIC", 0, null, PeriodType.LAST_30_DAYS))
                .thenThrow(new NoSuchElementException("Linha do ranking não encontrada"));
        mockMvc.perform(get("/ranking/details").param("region", "SP").param("model", "HONDA CIVIC").param("year", "0"))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("erro inesperado → 500 sem expor a mensagem interna")
    void unexpectedError_hidesMessage() throws Exception {
        when(rankingService.getCities("SP")).thenThrow(new IllegalStateException("SQL: relation xyz does not exist"));

        mockMvc.perform(get("/ranking/cities").param("region", "SP"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.message").value("Unexpected error"));
    }
}
