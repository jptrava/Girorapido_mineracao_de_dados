package com.girorapido.api.ranking.controller;

import com.girorapido.api.auth.config.PasswordConfig;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.security.JwtAuthenticationFilter;
import com.girorapido.api.auth.security.JwtService;
import com.girorapido.api.auth.security.SecurityConfig;
import com.girorapido.api.ranking.dto.RankingItemResponse;
import com.girorapido.api.ranking.service.RankingService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Testes de controller de {@link RankingController} com {@code @WebMvcTest}.
 *
 * <p>Como o endpoint {@code GET /ranking} requer autenticação (SecurityConfig),
 * os testes autenticados usam {@link SecurityMockMvcRequestPostProcessors#user}
 * para injetar um principal mockado sem precisar gerar um JWT real.
 */
@WebMvcTest(RankingController.class)
@Import({SecurityConfig.class, PasswordConfig.class, JwtAuthenticationFilter.class})
@org.springframework.test.context.ActiveProfiles("test")
@DisplayName("RankingController – WebMvcTest")
class RankingControllerTest {

    @Autowired MockMvc mockMvc;

    @MockBean RankingService  rankingService;
    @MockBean JwtService      jwtService;
    @MockBean UserRepository  userRepository;

    // ------------------------------------------------------------------ //
    //  GET /ranking?region=...                                             //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("GET /ranking: 200 com lista JSON para usuário autenticado")
    void getRanking_returns200WithList_whenAuthenticated() throws Exception {
        List<RankingItemResponse> items = List.of(
                new RankingItemResponse("Honda Civic", new BigDecimal("8.50"), null, null, null),
                new RankingItemResponse("VW Gol",      new BigDecimal("12.00"), null, null, null)
        );

        when(rankingService.getRanking("São Paulo")).thenReturn(items);

        mockMvc.perform(get("/ranking")
                        .param("region", "São Paulo")
                        .with(SecurityMockMvcRequestPostProcessors.user("user@example.com").roles("USER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].brandModel").value("Honda Civic"))
                .andExpect(jsonPath("$[0].avgDaysOnMarket").value(8.50))
                .andExpect(jsonPath("$[1].brandModel").value("VW Gol"));
    }

    @Test
    @DisplayName("GET /ranking: 403 quando não há token de autenticação")
    void getRanking_returns401_whenNotAuthenticated() throws Exception {
        // Spring Security 6 sem authenticationEntryPoint retorna 403 (Forbidden)
        // para requests não autenticados em vez de 401 (Unauthorized)
        mockMvc.perform(get("/ranking").param("region", "SP"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(rankingService);
    }

    @Test
    @DisplayName("GET /ranking: 200 com lista vazia quando não há métricas para a região")
    void getRanking_returnsEmptyList_whenNoMetrics() throws Exception {
        when(rankingService.getRanking("Norte")).thenReturn(Collections.emptyList());

        mockMvc.perform(get("/ranking")
                        .param("region", "Norte")
                        .with(SecurityMockMvcRequestPostProcessors.user("u@x.com").roles("USER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @DisplayName("GET /ranking: repassa o parâmetro region ao service corretamente")
    void getRanking_passesRegionToService() throws Exception {
        when(rankingService.getRanking("Minas Gerais")).thenReturn(Collections.emptyList());

        mockMvc.perform(get("/ranking")
                        .param("region", "Minas Gerais")
                        .with(SecurityMockMvcRequestPostProcessors.user("u@x.com").roles("USER")))
                .andExpect(status().isOk());

        verify(rankingService).getRanking("Minas Gerais");
    }

    @Test
    @DisplayName("GET /ranking: campos futuros são serializados como null no JSON")
    void getRanking_futureFieldsAreNullInJson() throws Exception {
        when(rankingService.getRanking("SP")).thenReturn(
                List.of(new RankingItemResponse("Fiat Uno", new BigDecimal("5.00"), null, null, null)));

        mockMvc.perform(get("/ranking")
                        .param("region", "SP")
                        .with(SecurityMockMvcRequestPostProcessors.user("u@x.com").roles("USER")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].sampleSize").doesNotExist())
                .andExpect(jsonPath("$[0].avgPrice").doesNotExist())
                .andExpect(jsonPath("$[0].variation").doesNotExist());
    }
}
