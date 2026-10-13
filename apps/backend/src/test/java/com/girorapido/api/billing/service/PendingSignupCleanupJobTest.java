package com.girorapido.api.billing.service;

import com.girorapido.api.billing.repository.PendingSignupRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("PendingSignupCleanupJob")
class PendingSignupCleanupJobTest {

    @Test
    @DisplayName("apaga só o que tem mais de 2 dias")
    void deletesOlderThanTtl() {
        var repository = mock(PendingSignupRepository.class);
        when(repository.deleteByCreatedAtBefore(any())).thenReturn(3L);

        new PendingSignupCleanupJob(repository).run();

        var cutoff = ArgumentCaptor.forClass(Instant.class);
        verify(repository).deleteByCreatedAtBefore(cutoff.capture());
        assertThat(Duration.between(cutoff.getValue(), Instant.now())).isBetween(Duration.ofHours(47), Duration.ofHours(49));
    }
}
