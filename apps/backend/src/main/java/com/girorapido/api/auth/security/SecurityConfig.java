package com.girorapido.api.auth.security;

import jakarta.servlet.DispatcherType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
public class SecurityConfig {
    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    public SecurityConfig(JwtAuthenticationFilter jwtAuthenticationFilter) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                // Sem token (ou token inválido) → 401: o frontend usa esse status para levar ao login.
                .exceptionHandling(e -> e
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
                        // /ranking sem assinatura ativa → 402 (o frontend leva à tela de assinatura).
                        // Assinante cujo plano não cobre a rota, ou qualquer outra rota negada (/admin) → 403.
                        .accessDeniedHandler((req, res, ex) -> {
                            var auth = SecurityContextHolder.getContext().getAuthentication();
                            boolean subscribed = auth != null && auth.getAuthorities().stream()
                                    .anyMatch(a -> a.getAuthority().equals(JwtAuthenticationFilter.SUBSCRIBED));
                            boolean paymentIssue = !subscribed && req.getRequestURI().startsWith("/ranking");
                            res.setStatus((paymentIssue ? HttpStatus.PAYMENT_REQUIRED : HttpStatus.FORBIDDEN).value());
                        }))
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ERROR, DispatcherType.FORWARD).permitAll()
                        .requestMatchers(
                                "/auth/**",
                                "/billing/checkout",
                                "/billing/checkout-status",
                                "/billing/webhook",
                                "/error",
                                "/actuator/**",
                                "/health",
                                "/v3/api-docs/**",
                                "/swagger-ui/**",
                                "/swagger-ui.html"
                        ).permitAll()
                        .requestMatchers("/admin/**").hasAuthority("ROLE_ADMIN")
                        .requestMatchers("/ranking/opportunities", "/ranking/opportunities/**")
                        .hasAnyAuthority(JwtAuthenticationFilter.PLAN_ULTIMATE, "ROLE_ADMIN")
                        .requestMatchers("/ranking/**")
                        .hasAnyAuthority(JwtAuthenticationFilter.SUBSCRIBED, "ROLE_ADMIN")
                        .anyRequest().authenticated())
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }
}
