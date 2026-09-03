package com.girorapido.worker.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisConnection;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.connection.RedisStreamCommands;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.*;

/**
 * Testes unitários de {@link RedisStreamInitializer}.
 *
 * <p>Como o Java 24 + GraalVM impedem o Mockito de instrumentar
 * {@code StringRedisTemplate} via Byte Buddy, usamos um {@link FakeRedisTemplate}
 * que estende a própria classe e substitui apenas o método {@code execute(RedisCallback)}.
 */
@DisplayName("RedisStreamInitializer – unitário")
class RedisStreamInitializerTest {

    private static final String STREAM_KEY = "listings-stream";
    private static final String GROUP_NAME = "worker-group";

    // ------------------------------------------------------------------ //
    //  Fake de StringRedisTemplate                                         //
    // ------------------------------------------------------------------ //

    /**
     * Subclasse de {@code StringRedisTemplate} que intercepta
     * {@code execute(RedisCallback)} sem necessidade de Mockito inline.
     */
    static class FakeRedisTemplate extends StringRedisTemplate {

        /** Exceção que deve ser lançada (null = sucesso). */
        RuntimeException exceptionToThrow;

        /** Quantas vezes execute() foi chamado. */
        final AtomicInteger callCount = new AtomicInteger(0);

        FakeRedisTemplate() {
            // StringRedisTemplate exige um factory, mas não vamos de fato conectar
            super();
        }

        @Override
        @SuppressWarnings("unchecked")
        public <T> T execute(RedisCallback<T> action) {
            callCount.incrementAndGet();
            if (exceptionToThrow != null) {
                throw exceptionToThrow;
            }
            return null;
        }
    }

    // ------------------------------------------------------------------ //
    //  Setup                                                               //
    // ------------------------------------------------------------------ //

    private FakeRedisTemplate fakeTemplate;
    private RedisStreamInitializer initializer;

    @BeforeEach
    void setUp() {
        fakeTemplate = new FakeRedisTemplate();
        initializer  = new RedisStreamInitializer(fakeTemplate);
        ReflectionTestUtils.setField(initializer, "STREAM_KEY", STREAM_KEY);
        ReflectionTestUtils.setField(initializer, "GROUP_NAME", GROUP_NAME);
    }

    // ------------------------------------------------------------------ //
    //  run()                                                               //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("run() deve chamar execute() para criar o consumer group")
    void run_shouldCallExecute() throws Exception {
        initializer.run();

        assertThat(fakeTemplate.callCount.get())
                .as("execute() deve ser chamado exatamente uma vez")
                .isEqualTo(1);
    }

    // ------------------------------------------------------------------ //
    //  createConsumerGroup – caminho feliz                                 //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("createConsumerGroup(): grupo criado com sucesso não lança exceção")
    void createConsumerGroup_success_doesNotThrow() {
        assertThatNoException().isThrownBy(() -> initializer.run());
    }

    // ------------------------------------------------------------------ //
    //  createConsumerGroup – BUSYGROUP                                     //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("createConsumerGroup(): exceção BUSYGROUP direta é silenciada")
    void createConsumerGroup_busyGroupDirect_isSilenced() {
        fakeTemplate.exceptionToThrow =
                new RuntimeException("ERR BUSYGROUP Consumer Group name already exists");

        assertThatNoException().isThrownBy(() -> initializer.run());
    }

    @Test
    @DisplayName("createConsumerGroup(): BUSYGROUP aninhado na causa também é silenciado")
    void createConsumerGroup_busyGroupWrappedInCause_isSilenced() {
        RuntimeException inner = new RuntimeException("BUSYGROUP Consumer Group name already exists");
        RuntimeException outer = new RuntimeException("Redis command failed", inner);

        fakeTemplate.exceptionToThrow = outer;

        assertThatNoException().isThrownBy(() -> initializer.run());
    }

    // ------------------------------------------------------------------ //
    //  createConsumerGroup – falha genérica                               //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("createConsumerGroup(): exceção genérica é relançada como IllegalStateException")
    void createConsumerGroup_genericException_throwsIllegalStateException() {
        RuntimeException generic = new RuntimeException("Connection refused");
        fakeTemplate.exceptionToThrow = generic;

        assertThatThrownBy(() -> initializer.run())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Redis Stream consumer group")
                .hasCause(generic);
    }

    @Test
    @DisplayName("createConsumerGroup(): causa com mensagem null não causa NullPointerException")
    void createConsumerGroup_nullMessageInCause_doesNotThrowNPE() {
        RuntimeException causeWithNull = new RuntimeException((String) null);
        RuntimeException outer = new RuntimeException("Wrapper", causeWithNull);

        fakeTemplate.exceptionToThrow = outer;

        // Não é BUSYGROUP → deve relançar como IllegalStateException, não NPE
        assertThatThrownBy(() -> initializer.run())
                .isInstanceOf(IllegalStateException.class);
    }
}
