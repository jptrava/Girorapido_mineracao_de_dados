package com.girorapido.api.auth.security;

import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.ranking.controller.RankingController;
import com.girorapido.api.ranking.service.RankingService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** {@code /ranking/**} exige JWT (docs/dados.md, decisão 26). */
@WebMvcTest(RankingController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
@ActiveProfiles("test")
@DisplayName("SecurityConfig — /ranking autenticado")
class SecurityConfigTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;

    @MockitoBean private RankingService rankingService;
    @MockitoBean private UserRepository userRepository;

    @Test
    @DisplayName("sem token → 401")
    void withoutToken_isUnauthorized() throws Exception {
        mockMvc.perform(get("/ranking/cities").param("region", "SP"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("token inválido → 401")
    void invalidToken_isUnauthorized() throws Exception {
        mockMvc.perform(get("/ranking/cities").param("region", "SP").header("Authorization", "Bearer nao-e-jwt"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("token válido → 200")
    void validToken_isOk() throws Exception {
        User user = new User("lojista@girorapido.com", "hash", UserRole.USER);
        when(userRepository.findByEmail(anyString())).thenReturn(Optional.of(user));
        when(rankingService.getCities("SP")).thenReturn(List.of("Campinas"));

        mockMvc.perform(get("/ranking/cities").param("region", "SP")
                        .header("Authorization", "Bearer " + jwtService.generateToken(user)))
                .andExpect(status().isOk());
    }
}
