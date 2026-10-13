package com.girorapido.api.billing.config;

import com.girorapido.api.billing.service.RateLimiter;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Limita por IP o início de checkout (público e caro: BCrypt + sessão no Stripe).
 * O IP real vem do X-Forwarded-For do Nginx (server.forward-headers-strategy=native).
 */
@Component
public class CheckoutRateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(CheckoutRateLimitFilter.class);

    private final RateLimiter limiter;

    public CheckoutRateLimitFilter(@Value("${app.billing.checkout-rate-limit-per-minute:5}") int perMinute) {
        this.limiter = new RateLimiter(perMinute, 60_000);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !(request.getMethod().equals("POST") && request.getRequestURI().equals("/billing/checkout"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (limiter.tryAcquire(request.getRemoteAddr(), System.currentTimeMillis())) {
            chain.doFilter(request, response);
            return;
        }
        log.warn("Limite de checkout excedido para {}", request.getRemoteAddr());
        response.setStatus(429);
        response.setHeader("Retry-After", "60");
        response.setContentType("application/json");
        response.getWriter().write("{\"error\":\"Too Many Requests\",\"message\":\"Too many attempts\"}");
    }
}
