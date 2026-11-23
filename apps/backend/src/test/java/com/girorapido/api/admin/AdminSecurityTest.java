package com.girorapido.api.admin;

import com.girorapido.api.access.service.AccessTracker;
import com.girorapido.api.admin.controller.AdminController;
import com.girorapido.api.admin.dto.AdminMetricsResponse;
import com.girorapido.api.admin.service.AdminService;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.auth.security.JwtAuthenticationFilter;
import com.girorapido.api.auth.security.JwtService;
import com.girorapido.api.auth.security.SecurityConfig;
import com.girorapido.api.billing.entity.Plan;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtService.class})
@ActiveProfiles("test")
@DisplayName("SecurityConfig — /admin só para ADMIN")
class AdminSecurityTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private JwtService jwtService;
    @MockitoBean private AdminService adminService;
    @MockitoBean private UserRepository userRepository;
    @MockitoBean private SubscriptionRepository subscriptionRepository;
    @MockitoBean private AccessTracker accessTracker;

    private String tokenOf(UserRole role) {
        User user = new User("quem@girorapido.com", "hash", role);
        when(userRepository.findByEmail(anyString())).thenReturn(Optional.of(user));
        when(subscriptionRepository.findByUserId(any()))
                .thenReturn(Optional.of(new Subscription(UUID.randomUUID(), "c", "s", "active", Plan.ULTIMATE, null)));
        when(adminService.metrics()).thenReturn(new AdminMetricsResponse(null, null, null));
        return jwtService.generateToken(user);
    }

    @Test
    @DisplayName("sem token → 401")
    void withoutToken() throws Exception {
        mockMvc.perform(get("/admin/metrics")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("lojista (mesmo Ultimate ativo) → 403, nunca 402")
    void user_isForbidden() throws Exception {
        mockMvc.perform(get("/admin/metrics").header("Authorization", "Bearer " + tokenOf(UserRole.USER)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("ADMIN → 200")
    void admin_isOk() throws Exception {
        mockMvc.perform(get("/admin/metrics").header("Authorization", "Bearer " + tokenOf(UserRole.ADMIN)))
                .andExpect(status().isOk());
    }
}
