package com.girorapido.api.access.service;

import com.girorapido.api.access.repository.AccessRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Registra que a conta está usando o produto. Grava no máximo uma vez a cada {@link #WRITE_INTERVAL}
 * por conta (memória do processo), para não escrever no banco a cada requisição. Falha na gravação
 * só vai para o log: medir uso nunca derruba a requisição do lojista.
 */
@Service
public class AccessTracker {

    private static final Logger log = LoggerFactory.getLogger(AccessTracker.class);

    /** Bem menor que o intervalo de sessão (30 min), para o "último acesso" atrasar no máximo isso. */
    static final Duration WRITE_INTERVAL = Duration.ofMinutes(5);

    private final AccessRepository accessRepository;
    private final Clock clock;
    // Uma entrada por conta que usou desde que o processo subiu: cresce com o número de contas, não de requisições.
    private final Map<UUID, Instant> lastWrite = new ConcurrentHashMap<>();

    @Autowired
    public AccessTracker(AccessRepository accessRepository) {
        this(accessRepository, Clock.systemUTC());
    }

    AccessTracker(AccessRepository accessRepository, Clock clock) {
        this.accessRepository = accessRepository;
        this.clock = clock;
    }

    public void track(UUID userId) {
        Instant now = clock.instant();
        boolean[] due = {false};
        lastWrite.compute(userId, (id, last) -> {
            if (last != null && last.plus(WRITE_INTERVAL).isAfter(now)) return last;
            due[0] = true;
            return now;
        });
        if (!due[0]) return;

        try {
            accessRepository.recordActivity(userId);
        } catch (RuntimeException e) {
            // Libera a próxima tentativa em vez de esperar o intervalo inteiro.
            lastWrite.remove(userId);
            log.warn("Falha ao registrar acesso da conta {}: {}", userId, e.getMessage());
        }
    }
}
