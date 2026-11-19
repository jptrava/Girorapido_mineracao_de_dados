package com.girorapido.worker;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * Postgres real (Testcontainers) com o schema aplicado pelas migrations do backend
 * (fonte única de verdade; o worker não tem migrations próprias).
 */
public abstract class PostgresTestSupport {

    /**
     * Um container só para a suíte inteira (sobe uma vez, o Ryuk derruba no fim). Com {@code @Container}
     * ele reiniciava a cada classe, e o Spring reaproveitava contextos em cache apontando para a porta antiga.
     */
    protected static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
                    .withDatabaseName("girorapido_test")
                    .withUsername("test")
                    .withPassword("test");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.enabled", () -> "true");
        // CWD dos testes = apps/worker
        registry.add("spring.flyway.locations", () -> "filesystem:../backend/src/main/resources/db/migration");
    }
}
