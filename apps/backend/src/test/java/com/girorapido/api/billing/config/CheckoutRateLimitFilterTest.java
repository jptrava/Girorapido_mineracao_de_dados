package com.girorapido.api.billing.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("CheckoutRateLimitFilter")
class CheckoutRateLimitFilterTest {

    private final CheckoutRateLimitFilter filter = new CheckoutRateLimitFilter(2);

    private int call(String method, String uri, String ip) throws Exception {
        var request = new MockHttpServletRequest(method, uri);
        request.setRemoteAddr(ip);
        var response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }

    @Test
    @DisplayName("3º POST /billing/checkout do mesmo IP no minuto → 429")
    void thirdCheckoutIsRejected() throws Exception {
        assertThat(call("POST", "/billing/checkout", "9.9.9.9")).isEqualTo(200);
        assertThat(call("POST", "/billing/checkout", "9.9.9.9")).isEqualTo(200);
        assertThat(call("POST", "/billing/checkout", "9.9.9.9")).isEqualTo(429);
        assertThat(call("POST", "/billing/checkout", "8.8.8.8")).isEqualTo(200);
    }

    @Test
    @DisplayName("outras rotas (webhook, login) não entram no limite")
    void otherRoutesAreUntouched() throws Exception {
        for (int i = 0; i < 10; i++) {
            assertThat(call("POST", "/billing/webhook", "9.9.9.9")).isEqualTo(200);
            assertThat(call("POST", "/auth/login", "9.9.9.9")).isEqualTo(200);
        }
    }
}
