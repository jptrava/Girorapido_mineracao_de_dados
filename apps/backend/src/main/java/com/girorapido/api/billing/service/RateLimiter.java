package com.girorapido.api.billing.service;

import java.util.concurrent.ConcurrentHashMap;

/**
 * Janela fixa por chave (IP). Em memória: vale por instância do backend.
 * ponytail: com mais de uma instância o limite multiplica; aí migrar para Redis ou limit_req no Nginx.
 */
public class RateLimiter {

    private static final int MAX_KEYS = 10_000;

    private record Window(long start, int count) {}

    private final int limit;
    private final long windowMillis;
    private final ConcurrentHashMap<String, Window> windows = new ConcurrentHashMap<>();

    public RateLimiter(int limit, long windowMillis) {
        this.limit = limit;
        this.windowMillis = windowMillis;
    }

    /** true se a requisição passa; false se a chave estourou o limite da janela atual. */
    public boolean tryAcquire(String key, long nowMillis) {
        if (windows.size() > MAX_KEYS) {
            windows.values().removeIf(w -> nowMillis - w.start >= windowMillis);
        }
        Window updated = windows.compute(key, (k, w) ->
                w == null || nowMillis - w.start >= windowMillis ? new Window(nowMillis, 1) : new Window(w.start, w.count + 1));
        return updated.count <= limit;
    }
}
