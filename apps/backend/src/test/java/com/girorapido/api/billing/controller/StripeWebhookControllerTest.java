package com.girorapido.api.billing.controller;

import com.girorapido.api.access.service.AccessTracker;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.security.JwtAuthenticationFilter;
import com.girorapido.api.auth.security.JwtService;
import com.girorapido.api.auth.security.SecurityConfig;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import com.girorapido.api.billing.service.StripeWebhookService;
import com.stripe.exception.SignatureVerificationException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(StripeWebhookController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
@ActiveProfiles("test")
@DisplayName("POST /billing/webhook")
class StripeWebhookControllerTest {

    @Autowired private MockMvc mockMvc;

    @MockitoBean private StripeWebhookService webhookService;
    @MockitoBean private UserRepository userRepository;
    @MockitoBean private SubscriptionRepository subscriptionRepository;
    @MockitoBean private AccessTracker accessTracker;

    @Test
    @DisplayName("é público (sem JWT) e responde 200 quando o serviço aceita o evento")
    void validEvent_isOkWithoutJwt() throws Exception {
        mockMvc.perform(post("/billing/webhook").header("Stripe-Signature", "t=1,v1=ok").content("{}"))
                .andExpect(status().isOk());

        verify(webhookService).handle("{}", "t=1,v1=ok");
    }

    @Test
    @DisplayName("assinatura inválida → 400")
    void invalidSignature_isBadRequest() throws Exception {
        doThrow(new SignatureVerificationException("bad", "sig")).when(webhookService).handle("{}", "t=1,v1=bad");

        mockMvc.perform(post("/billing/webhook").header("Stripe-Signature", "t=1,v1=bad").content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("sem o header Stripe-Signature → 400")
    void missingSignature_isBadRequest() throws Exception {
        mockMvc.perform(post("/billing/webhook").content("{}")).andExpect(status().isBadRequest());
    }
}
