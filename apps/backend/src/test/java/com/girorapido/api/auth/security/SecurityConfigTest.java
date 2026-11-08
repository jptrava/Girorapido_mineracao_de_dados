package com.girorapido.api.auth.security;

import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import com.girorapido.api.ranking.controller.RankingController;
import com.girorapido.api.ranking.service.OpportunityService;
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
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** {@code /ranking/**} exige JWT (docs/dados.md, decisão 26) e assinatura ativa (ou ADMIN). */
@WebMvcTest(RankingController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
@ActiveProfiles("test")
@DisplayName("SecurityConfig — /ranking autenticado")
class SecurityConfigTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;

    @MockitoBean private RankingService rankingService;
    @MockitoBean private OpportunityService opportunityService;
    @MockitoBean private UserRepository userRepository;
    @MockitoBean private SubscriptionRepository subscriptionRepository;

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

    private void asUser(UserRole role, String subscriptionStatus) {
        User user = new User("lojista@girorapido.com", "hash", role);
        when(userRepository.findByEmail(anyString())).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(any())).thenReturn(subscriptionStatus == null
                ? Optional.empty()
                : Optional.of(new Subscription(UUID.randomUUID(), "cus_1", "sub_1", subscriptionStatus, null)));
        when(rankingService.getCities("SP")).thenReturn(List.of("Campinas"));
        token = jwtService.generateToken(user);
    }

    private String token;

    private org.springframework.test.web.servlet.ResultActions getCities() throws Exception {
        return mockMvc.perform(get("/ranking/cities").param("region", "SP").header("Authorization", "Bearer " + token));
    }

    @Test
    @DisplayName("token válido com assinatura ativa → 200")
    void activeSubscription_isOk() throws Exception {
        asUser(UserRole.USER, "active");
        getCities().andExpect(status().isOk());
    }

    @Test
    @DisplayName("token válido sem assinatura → 402")
    void noSubscription_isPaymentRequired() throws Exception {
        asUser(UserRole.USER, null);
        getCities().andExpect(status().isPaymentRequired());
    }

    @Test
    @DisplayName("assinatura cancelada → 402")
    void canceledSubscription_isPaymentRequired() throws Exception {
        asUser(UserRole.USER, "canceled");
        getCities().andExpect(status().isPaymentRequired());
    }

    @Test
    @DisplayName("ADMIN acessa sem assinatura → 200")
    void admin_isOkWithoutSubscription() throws Exception {
        asUser(UserRole.ADMIN, null);
        getCities().andExpect(status().isOk());
    }
}
