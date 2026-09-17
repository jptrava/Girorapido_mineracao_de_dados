package com.girorapido.worker.repository;

import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.entity.ListingStatus;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.*;

import org.springframework.transaction.annotation.Transactional;

/**
 * Testes de integração de {@link DealerListingRepository} com PostgreSQL real
 * provisionado via Testcontainers.
 *
 * <p>Usa {@code @DataJpaTest} para carregar apenas a camada JPA + Flyway,
 * sem o contexto completo do Spring (sem Redis, sem consumer, etc.).
 * Cada teste roda em transação própria com rollback automático ao final.
 */
@DataJpaTest
@ActiveProfiles("jpa-test")
@Testcontainers
@Transactional
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@DisplayName("DealerListingRepository – integração")
class DealerListingRepositoryIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"))
                    .withDatabaseName("girorapido_test")
                    .withUsername("test")
                    .withPassword("test");

    @DynamicPropertySource
    static void postgresProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url",      POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.datasource.driver-class-name", () -> "org.postgresql.Driver");
        registry.add("spring.flyway.enabled", () -> "true");
        // O worker não é dono do schema — as migrations vivem no apps/backend (fonte única
        // de verdade). Aponta o Flyway de teste para lá via caminho relativo (CWD = apps/worker).
        registry.add("spring.flyway.locations", () -> "filesystem:../backend/src/main/resources/db/migration");
    }

    @Autowired
    private DealerListingRepository repository;

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    private static final Instant NOW = Instant.parse("2026-06-01T12:00:00Z");

    private DealerListing listing(String externalId, String portal) {
        return DealerListing.create(externalId, portal, "VW Gol 1.0",
                new BigDecimal("35000.00"), "São Paulo - SP", NOW);
    }

    // ------------------------------------------------------------------ //
    //  findByPortalAndExternalId                                           //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("findByPortalAndExternalId(): retorna listing quando existe")
    void findByPortalAndExternalId_found() {
        repository.save(listing("ext-001", "olx"));

        Optional<DealerListing> result = repository.findByPortalAndExternalId("olx", "ext-001");

        assertThat(result).isPresent();
        assertThat(result.get().getExternalId()).isEqualTo("ext-001");
        assertThat(result.get().getPortal()).isEqualTo("olx");
    }

    @Test
    @DisplayName("findByPortalAndExternalId(): retorna vazio quando não existe")
    void findByPortalAndExternalId_notFound() {
        Optional<DealerListing> result = repository.findByPortalAndExternalId("webmotors", "ext-999");

        assertThat(result).isEmpty();
    }

    @Test
    @DisplayName("findByPortalAndExternalId(): busca é case-sensitive por portal")
    void findByPortalAndExternalId_caseSensitivePortal() {
        repository.save(listing("ext-001", "olx"));

        assertThat(repository.findByPortalAndExternalId("OLX", "ext-001")).isEmpty();
        assertThat(repository.findByPortalAndExternalId("olx", "ext-001")).isPresent();
    }

    @Test
    @DisplayName("findByPortalAndExternalId(): mesmo externalId em portais diferentes retorna o correto")
    void findByPortalAndExternalId_sameExternalIdDifferentPortals() {
        repository.save(listing("ext-001", "olx"));
        repository.save(listing("ext-001", "webmotors"));

        Optional<DealerListing> result = repository.findByPortalAndExternalId("webmotors", "ext-001");

        assertThat(result).isPresent();
        assertThat(result.get().getPortal()).isEqualTo("webmotors");
    }

    // ------------------------------------------------------------------ //
    //  save() – constraint unique                                          //
    // ------------------------------------------------------------------ //

    @Test
    @Transactional(propagation = org.springframework.transaction.annotation.Propagation.NOT_SUPPORTED)
    @DisplayName("save(): lança exceção ao violar unique constraint (portal + externalId)")
    void save_duplicatePortalAndExternalId_throwsException() {
        repository.save(listing("ext-dup", "olx"));
        repository.flush();

        assertThatThrownBy(() -> {
            repository.saveAndFlush(listing("ext-dup", "olx"));
        }).isInstanceOf(Exception.class); // DataIntegrityViolationException ou ConstraintViolationException

        // limpeza manual pois está fora da transação com rollback automático
        repository.deleteAll();
    }

    // ------------------------------------------------------------------ //
    //  save() e findAll()                                                  //
    // ------------------------------------------------------------------ //

    @Test
    @DisplayName("save(): persiste listing com valores corretos")
    void save_persistsCorrectly() {
        DealerListing saved = repository.save(listing("ext-200", "icarros"));

        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getStatus()).isEqualTo(ListingStatus.ACTIVE);
        assertThat(saved.isGhost()).isFalse();
        assertThat(saved.getSoldAt()).isNull();
        assertThat(saved.getFirstSeenAt()).isEqualTo(NOW);
        assertThat(saved.getLastSeenAt()).isEqualTo(NOW);
    }

    @Test
    @DisplayName("findAll(): retorna todos os listings salvos")
    void findAll_returnsAllSavedListings() {
        repository.save(listing("ext-001", "olx"));
        repository.save(listing("ext-002", "olx"));
        repository.save(listing("ext-003", "webmotors"));

        List<DealerListing> all = repository.findAll();

        assertThat(all).hasSize(3);
    }
}
