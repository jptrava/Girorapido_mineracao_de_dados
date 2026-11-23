package com.girorapido.api.access.service;

import com.girorapido.api.access.repository.AccessRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.*;

@DisplayName("AccessTracker – unitário")
class AccessTrackerTest {

    /** Relógio que o teste avança. */
    static final class MutableClock extends Clock {
        Instant now = Instant.parse("2026-11-23T12:00:00Z");
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return this; }
        @Override public Instant instant() { return now; }
    }

    private final AccessRepository repository = mock(AccessRepository.class);
    private final MutableClock clock = new MutableClock();
    private final AccessTracker tracker = new AccessTracker(repository, clock);
    private final UUID user = UUID.randomUUID();

    @Test
    @DisplayName("grava no máximo uma vez a cada 5 minutos por conta")
    void throttlesWritesPerUser() {
        tracker.track(user);
        clock.now = clock.now.plusSeconds(60);
        tracker.track(user);
        verify(repository, times(1)).recordActivity(user);

        UUID other = UUID.randomUUID();
        tracker.track(other);
        verify(repository).recordActivity(other);

        clock.now = clock.now.plus(AccessTracker.WRITE_INTERVAL);
        tracker.track(user);
        verify(repository, times(2)).recordActivity(user);
    }

    @Test
    @DisplayName("falha no banco não derruba a requisição e a próxima chamada tenta de novo")
    void failureIsSwallowedAndRetried() {
        doThrow(new RuntimeException("banco fora")).doNothing().when(repository).recordActivity(user);

        assertThatCode(() -> tracker.track(user)).doesNotThrowAnyException();
        tracker.track(user);

        verify(repository, times(2)).recordActivity(user);
    }
}
