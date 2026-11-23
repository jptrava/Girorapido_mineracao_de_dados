package com.girorapido.api.access.repository;

import com.girorapido.api.admin.dto.AdminUserRow;
import com.girorapido.api.admin.dto.AdminUserSort;
import com.girorapido.api.admin.repository.AdminRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static com.girorapido.api.access.repository.AccessRepository.TODAY_SP;
import static org.assertj.core.api.Assertions.assertThat;

/** Registro de acesso e métricas de uso do painel contra Postgres real, schema via Flyway. */
@DataJpaTest
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import({AccessRepository.class, AdminRepository.class})
@DisplayName("Acesso das contas — integração (Postgres)")
class AccessIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired AccessRepository accessRepository;
    @Autowired AdminRepository adminRepository;
    @Autowired JdbcTemplate jdbc;

    @Test
    @DisplayName("atividade seguida é um acesso só; depois de 30 min parado abre outro")
    void sessionsSplitBy30MinutesGap() {
        UUID user = user("ana@loja.com", "1 day", true);

        accessRepository.recordActivity(user);
        accessRepository.recordActivity(user);
        assertThat(sessionsToday(user)).isEqualTo(1);

        jdbc.update("UPDATE user_access_days SET last_at = now() - interval '40 minutes' WHERE user_id = ?", user);
        accessRepository.recordActivity(user);
        assertThat(sessionsToday(user)).isEqualTo(2);
    }

    @Test
    @DisplayName("tabela de contas: último acesso, acessos e dias ativos em 30 dias, ordem por acesso")
    void userRowsCarryUsage() {
        UUID frequent = user("frequente@loja.com", "60 days", true);
        UUID old = user("antigo@loja.com", "90 days", true);
        user("nunca@loja.com", "1 day", true);
        day(frequent, 0, 3);
        day(frequent, 5, 2);
        day(frequent, 40, 9);   // fora da janela de 30 dias
        day(old, 20, 1);

        var rows = adminRepository.findUsers(null, AdminUserSort.LAST_ACCESS, 10, 0);

        assertThat(rows).extracting(AdminUserRow::email)
                .containsExactly("frequente@loja.com", "antigo@loja.com", "nunca@loja.com");
        AdminUserRow first = rows.get(0);
        assertThat(first.accesses30d()).isEqualTo(5);
        assertThat(first.activeDays30d()).isEqualTo(2);
        assertThat(first.lastAccessAt()).isNotNull();
        assertThat(rows.get(2).lastAccessAt()).isNull();
        assertThat(rows.get(2).accesses30d()).isZero();
    }

    @Test
    @DisplayName("métricas de uso: ativos hoje/7/30 dias e assinantes parados há 14 dias")
    void usageMetrics() {
        UUID today = user("hoje@loja.com", "60 days", true);
        UUID week = user("semana@loja.com", "60 days", true);
        UUID idle = user("parado@loja.com", "60 days", true);
        user("nova@loja.com", "2 days", true);           // nunca acessou, mas é nova: não está parada
        UUID canceled = user("cancelada@loja.com", "60 days", false);
        day(today, 0, 1);
        day(week, 3, 1);
        day(idle, 20, 1);
        day(canceled, 25, 1);
        day(week, 10, 1);   // semana anterior: conta para a comparação, não para os 7 dias

        var usage = adminRepository.usageMetrics();

        assertThat(usage.activeToday()).isEqualTo(1);
        assertThat(usage.active7d()).isEqualTo(2);
        assertThat(usage.active30d()).isEqualTo(4);
        assertThat(usage.idleSubscribers()).isEqualTo(1);
        assertThat(usage.activePrevious7d()).isEqualTo(1);

        assertThat(usage.daily()).hasSize(30);
        assertThat(usage.daily().get(29).users()).isEqualTo(1);   // hoje
        assertThat(usage.daily().get(26).users()).isEqualTo(1);   // 3 dias atrás
        assertThat(usage.daily().get(28).users()).isZero();
        assertThat(usage.daily().stream().mapToLong(d -> d.users()).sum()).isEqualTo(5);
    }

    private UUID user(String email, String age, boolean activeSubscription) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, 'x', 'USER', now() - ?::interval)",
                id, email, age);
        jdbc.update("""
                INSERT INTO subscriptions (id, user_id, status, plan, source)
                VALUES (?, ?, ?, 'STANDARD', 'ADMIN')
                """, UUID.randomUUID(), id, activeSubscription ? "active" : "canceled");
        return id;
    }

    /** Uso {@code daysAgo} dias atrás (no fuso de São Paulo), com {@code sessions} acessos. */
    private void day(UUID user, int daysAgo, int sessions) {
        jdbc.update("INSERT INTO user_access_days (user_id, day, sessions, last_at) VALUES (?, " + TODAY_SP
                + " - ?, ?, now() - make_interval(days => ?))", user, daysAgo, sessions, daysAgo);
    }

    private int sessionsToday(UUID user) {
        return jdbc.queryForObject("SELECT sessions FROM user_access_days WHERE user_id = ? AND day = " + TODAY_SP,
                Integer.class, user);
    }
}
