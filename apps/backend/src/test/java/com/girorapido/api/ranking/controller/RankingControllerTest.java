package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.service.RankingService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
@DisplayName("RankingController – unitário")
class RankingControllerTest {

    @Mock
    private RankingService rankingService;

    @InjectMocks
    private RankingController rankingController;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.standaloneSetup(rankingController).build();
    }

    // ================================================================== //
    //  GET /ranking                                                        //
    // ================================================================== //

    @Test
    @DisplayName("getRanking(): chamada direta ao método delega para o RankingService")
    void getRanking_directMethodCall() {
        var response = new RankingResponse(Collections.emptyList(), 0, 20, 0, 0);
        when(rankingService.getRanking("SP", PeriodType.CURRENT, 0, 20)).thenReturn(response);

        RankingResponse result = rankingController.getRanking("SP", PeriodType.CURRENT, 0, 20);

        assertThat(result).isSameAs(response);
        verify(rankingService).getRanking("SP", PeriodType.CURRENT, 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: retorna 200 OK com valores padrão de paginação e período")
    void getRanking_viaMockMvc_defaultParameters() throws Exception {
        var items = List.of(
                new RankingItemResponse(1L, "Honda Civic", new BigDecimal("8.50"), null, null)
        );
        var response = new RankingResponse(items, 0, 20, 1, 1);

        when(rankingService.getRanking("São Paulo", PeriodType.CURRENT, 0, 20))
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

        verify(rankingService).getRanking("São Paulo", PeriodType.CURRENT, 0, 20);
    }

    @Test
    @DisplayName("GET /ranking: repassa parâmetros customizados de período, página e tamanho")
    void getRanking_viaMockMvc_customParameters() throws Exception {
        var response = new RankingResponse(Collections.emptyList(), 2, 10, 50, 5);

        when(rankingService.getRanking("RJ", PeriodType.THIS_MONTH, 2, 10))
                .thenReturn(response);

        mockMvc.perform(get("/ranking")
                        .param("region", "RJ")
                        .param("period", "THIS_MONTH")
                        .param("page", "2")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(2))
                .andExpect(jsonPath("$.size").value(10));

        verify(rankingService).getRanking("RJ", PeriodType.THIS_MONTH, 2, 10);
    }

    @Test
    @DisplayName("GET /ranking: retorna 400 Bad Request se o parâmetro region for omitido")
    void getRanking_viaMockMvc_missingRegion() throws Exception {
        mockMvc.perform(get("/ranking"))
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
        when(rankingService.getDetail("SP", "Honda Civic")).thenReturn(detailResponse);

        RankingDetailResponse result = rankingController.getRankingDetail("SP", "Honda Civic");

        assertThat(result).isSameAs(detailResponse);
        verify(rankingService).getDetail("SP", "Honda Civic");
    }

    @Test
    @DisplayName("GET /ranking/details: retorna 200 OK com detalhes do modelo e listagens")
    void getRankingDetail_viaMockMvc() throws Exception {
        var listings = List.of(
                new ListingSummaryResponse("Loja Carros", new BigDecimal("90000.00"), 25000, 2021, "https://url.com/1")
        );
        var detailResponse = new RankingDetailResponse(
                "Toyota Corolla", new BigDecimal("9.20"), new BigDecimal("90000.00"),
                new BigDecimal("85000.00"), new BigDecimal("95000.00"), 1, listings
        );

        when(rankingService.getDetail("SP", "Toyota Corolla")).thenReturn(detailResponse);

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
                .andExpect(jsonPath("$.listings[0].vehicleYear").value(2021));

        verify(rankingService).getDetail("SP", "Toyota Corolla");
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
}
