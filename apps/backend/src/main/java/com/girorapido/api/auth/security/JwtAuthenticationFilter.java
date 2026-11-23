package com.girorapido.api.auth.security;

import com.girorapido.api.access.service.AccessTracker;
import com.girorapido.api.auth.entity.User;
import com.girorapido.api.auth.entity.UserRole;
import com.girorapido.api.auth.repository.UserRepository;
import com.girorapido.api.billing.entity.Subscription;
import com.girorapido.api.billing.repository.SubscriptionRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    /** Authority de quem tem assinatura ativa; exigida em /ranking/**. */
    public static final String SUBSCRIBED = "SUBSCRIBED";

    /** Authority do plano ULTIMATE ativo; exigida em /ranking/opportunities/**. */
    public static final String PLAN_ULTIMATE = "PLAN_ULTIMATE";

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final AccessTracker accessTracker;

    public JwtAuthenticationFilter(JwtService jwtService, UserRepository userRepository,
                                   SubscriptionRepository subscriptionRepository, AccessTracker accessTracker) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.subscriptionRepository = subscriptionRepository;
        this.accessTracker = accessTracker;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain) throws ServletException, IOException {

        String authorizationHeader = request.getHeader("Authorization");

        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            filterChain.doFilter(request, response);
            return;
        }

        String token = authorizationHeader.substring(7);

        try {
            String username = jwtService.extractUsername(token);

            if (SecurityContextHolder.getContext().getAuthentication() == null) {
                User user = userRepository.findByEmail(username).orElse(null);

                if (user != null && jwtService.isTokenValid(token, user)) {
                    var authorities = new ArrayList<GrantedAuthority>();
                    authorities.add(new SimpleGrantedAuthority("ROLE_" + user.getRole().name()));
                    // ponytail: uma consulta por requisição; cachear por alguns segundos se pesar.
                    subscriptionRepository.findByUserId(user.getId()).filter(Subscription::isActive).ifPresent(s -> {
                        authorities.add(new SimpleGrantedAuthority(SUBSCRIBED));
                        if (s.getPlan().hasOpportunities()) authorities.add(new SimpleGrantedAuthority(PLAN_ULTIMATE));
                    });
                    var authentication = new UsernamePasswordAuthenticationToken(user,null, authorities);

                    SecurityContextHolder.getContext().setAuthentication(authentication);

                    // Uso do produto = lojista consultando o ranking; admin não entra na conta.
                    if (user.getRole() == UserRole.USER && isUsageRequest(request)) {
                        accessTracker.track(user.getId());
                    }
                }
            }

        } catch (Exception ignored) {

        }

        filterChain.doFilter(request, response);
    }

    private static boolean isUsageRequest(HttpServletRequest request) {
        String uri = request.getRequestURI();
        return uri != null && (uri.equals("/ranking") || uri.startsWith("/ranking/"));
    }
}