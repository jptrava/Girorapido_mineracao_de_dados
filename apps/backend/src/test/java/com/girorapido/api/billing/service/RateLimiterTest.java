package com.girorapido.api.billing.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("RateLimiter – janela fixa por chave")
class RateLimiterTest {

    @Test
    @DisplayName("bloqueia a partir da requisição seguinte ao limite")
    void blocksAfterLimit() {
        var limiter = new RateLimiter(3, 60_000);
        for (int i = 0; i < 3; i++) assertThat(limiter.tryAcquire("1.1.1.1", 1_000)).isTrue();
        assertThat(limiter.tryAcquire("1.1.1.1", 2_000)).isFalse();
    }

    @Test
    @DisplayName("cada IP tem a sua cota")
    void perKey() {
        var limiter = new RateLimiter(1, 60_000);
        assertThat(limiter.tryAcquire("1.1.1.1", 0)).isTrue();
        assertThat(limiter.tryAcquire("2.2.2.2", 0)).isTrue();
        assertThat(limiter.tryAcquire("1.1.1.1", 1)).isFalse();
    }

    @Test
    @DisplayName("libera de novo quando a janela passa")
    void resetsAfterWindow() {
        var limiter = new RateLimiter(1, 60_000);
        assertThat(limiter.tryAcquire("1.1.1.1", 0)).isTrue();
        assertThat(limiter.tryAcquire("1.1.1.1", 59_999)).isFalse();
        assertThat(limiter.tryAcquire("1.1.1.1", 60_000)).isTrue();
    }
}
