package com.girorapido.api.ranking.controller;

import com.girorapido.api.config.GlobalExceptionHandler;
import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.service.OpportunityService;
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
    @Mock private OpportunityService opportunityService;
    @InjectMocks private RankingController controller;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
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
    @DisplayName("GET /ranking/details: retorna 200 OK com métricas e anúncios")
    void details_success() throws Exception {
        var listings = List.of(
                new ListingSummaryResponse(
                        "Loja Carros", new BigDecimal("90000.00"), 25000, 2021,
                        "2.0 XEi", "2.0", "AUTOMATIC", "Campinas", new BigDecimal("12.0"), "https://url.com/1"
                )
        );
        var detailResponse = new RankingDetailResponse(
                "HONDA CIVIC", 2021, null, null, 1L, listings, List.of()
        );

        when(rankingService.getDetail("SP", "HONDA CIVIC", 2021, null, PeriodType.LAST_30_DAYS))
                .thenReturn(detailResponse);

        mockMvc.perform(get("/ranking/details")
                        .param("region", "SP")
                        .param("model", "HONDA CIVIC")
                        .param("year", "2021"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.normalizedModel").value("HONDA CIVIC"))
                .andExpect(jsonPath("$.vehicleYear").value(2021))
                .andExpect(jsonPath("$.listings[0].store").value("Loja Carros"))
                .andExpect(jsonPath("$.listings[0].price").value(90000.00));
    }

    @Test
    @DisplayName("GET /ranking/cities: retorna lista de cidades da região")
    void cities() throws Exception {
        when(rankingService.getCities("SP")).thenReturn(List.of("Campinas", "São Paulo"));

        mockMvc.perform(get("/ranking/cities").param("region", "SP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("Campinas"))
                .andExpect(jsonPath("$[1]").value("São Paulo"));
    }

    @Test
    @DisplayName("GET /ranking/brands: retorna marcas da região")
    void brands() throws Exception {
        when(rankingService.getBrands("SP")).thenReturn(List.of("FIAT", "HONDA"));

        mockMvc.perform(get("/ranking/brands").param("region", "SP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0]").value("FIAT"))
                .andExpect(jsonPath("$[1]").value("HONDA"));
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
