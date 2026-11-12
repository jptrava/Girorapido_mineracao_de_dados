package com.girorapido.api.admin.repository;

import com.girorapido.api.admin.dto.AdminMetricsResponse;
import com.girorapido.api.admin.dto.AdminUserRow;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/** Consultas de leitura do painel (users + subscriptions + read models). Só lê; escrever é com os repositórios JPA. */
@Repository
public class AdminRepository {

    /** Mesmos status de Subscription.ACTIVE_STATUSES. */
    private static final String ACTIVE = "s.status IN ('active', 'trialing')";

    private final JdbcTemplate jdbc;

    public AdminRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Contas de lojista (ADMIN fica de fora), mais novas primeiro; {@code search} filtra por trecho do e-mail. */
    public List<AdminUserRow> findUsers(String search, int limit, long offset) {
        var args = new ArrayList<Object>();
        String where = where(search, args);
        args.add(limit);
        args.add(offset);
        return jdbc.query("""
                SELECT u.id, u.email, u.created_at, s.plan, s.status, s.source, s.current_period_end,
                       COALESCE(%s, false) AS active
                  FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
                """.formatted(ACTIVE) + where + " ORDER BY u.created_at DESC, u.id LIMIT ? OFFSET ?",
                (rs, i) -> new AdminUserRow(rs.getObject("id", UUID.class), rs.getString("email"),
                        instant(rs.getTimestamp("created_at")), rs.getString("plan"), rs.getString("status"),
                        rs.getString("source"), instant(rs.getTimestamp("current_period_end")), rs.getBoolean("active")),
                args.toArray());
    }

    public long countUsers(String search) {
        var args = new ArrayList<Object>();
        String where = where(search, args);
        return jdbc.queryForObject("SELECT count(*) FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id" + where,
                Long.class, args.toArray());
    }

    private static String where(String search, List<Object> args) {
        String where = " WHERE u.role = 'USER'";
        if (search != null && !search.isBlank()) {
            // Escapa os curingas do LIKE: a busca é por texto literal.
            String literal = search.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
            where += " AND u.email LIKE ?";
            args.add("%" + literal + "%");
        }
        return where;
    }

    public AdminMetricsResponse.Accounts accountMetrics() {
        return jdbc.queryForObject("""
                SELECT count(*) AS total,
                       count(*) FILTER (WHERE %1$s) AS active,
                       count(*) FILTER (WHERE s.user_id IS NULL OR NOT (%1$s)) AS inactive,
                       count(*) FILTER (WHERE %1$s AND s.plan = 'STANDARD') AS standard_active,
                       count(*) FILTER (WHERE %1$s AND s.plan = 'ULTIMATE') AS ultimate_active,
                       count(*) FILTER (WHERE s.source = 'STRIPE') AS paid,
                       count(*) FILTER (WHERE s.source = 'ADMIN') AS granted,
                       count(*) FILTER (WHERE u.created_at >= now() - interval '7 days') AS new7d,
                       count(*) FILTER (WHERE u.created_at >= now() - interval '30 days') AS new30d
                  FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
                 WHERE u.role = 'USER'
                """.formatted(ACTIVE),
                (rs, i) -> new AdminMetricsResponse.Accounts(rs.getLong("total"), rs.getLong("active"),
                        rs.getLong("inactive"), rs.getLong("standard_active"), rs.getLong("ultimate_active"),
                        rs.getLong("paid"), rs.getLong("granted"), rs.getLong("new7d"), rs.getLong("new30d")));
    }

    public AdminMetricsResponse.DataHealth dataHealth() {
        return jdbc.queryForObject("""
                SELECT (SELECT count(*) FROM listings WHERE status = 'ACTIVE' AND NOT is_ghost) AS active_listings,
                       (SELECT count(*) FROM listings WHERE is_ghost) AS ghost_listings,
                       (SELECT count(DISTINCT (normalized_model, vehicle_year)) FROM model_market_metrics) AS ranked_models,
                       (SELECT max(updated_at) FROM model_market_metrics) AS last_metrics,
                       (SELECT max(last_seen_at) FROM listings) AS last_seen
                """,
                (rs, i) -> new AdminMetricsResponse.DataHealth(rs.getLong("active_listings"), rs.getLong("ghost_listings"),
                        rs.getLong("ranked_models"), instant(rs.getTimestamp("last_metrics")), instant(rs.getTimestamp("last_seen"))));
    }

    private static Instant instant(Timestamp timestamp) {
        return timestamp == null ? null : timestamp.toInstant();
    }
}
