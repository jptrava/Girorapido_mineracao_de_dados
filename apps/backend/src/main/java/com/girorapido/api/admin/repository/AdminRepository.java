package com.girorapido.api.admin.repository;

import com.girorapido.api.admin.dto.AdminMetricsResponse;
import com.girorapido.api.admin.dto.AdminUserRow;
import com.girorapido.api.admin.dto.AdminUserSort;
import org.springframework.jdbc.core.JdbcTemplate;
import static com.girorapido.api.access.repository.AccessRepository.TODAY_SP;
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

    /** Uso dos últimos 30 dias por conta (inclui hoje). */
    private static final String LAST_30_DAYS = "a.day > " + TODAY_SP + " - 30";

    /**
     * Contas de lojista (ADMIN fica de fora) com o uso de cada uma; {@code search} filtra por trecho do e-mail.
     * LAST_ACCESS: acesso mais recente primeiro, quem nunca acessou no fim.
     */
    public List<AdminUserRow> findUsers(String search, AdminUserSort sort, int limit, long offset) {
        var args = new ArrayList<Object>();
        String where = where(search, args);
        args.add(limit);
        args.add(offset);
        String order = sort == AdminUserSort.LAST_ACCESS
                ? " ORDER BY a.last_access_at DESC NULLS LAST, u.created_at DESC, u.id"
                : " ORDER BY u.created_at DESC, u.id";
        return jdbc.query("""
                SELECT u.id, u.email, u.created_at, s.plan, s.status, s.source, s.current_period_end,
                       COALESCE(%s, false) AS active,
                       a.last_access_at, a.accesses30d, a.active_days30d
                  FROM users u LEFT JOIN subscriptions s ON s.user_id = u.id
                  CROSS JOIN LATERAL (
                       SELECT max(a.last_at) AS last_access_at,
                              COALESCE(sum(a.sessions) FILTER (WHERE %s), 0) AS accesses30d,
                              count(*) FILTER (WHERE %2$s) AS active_days30d
                         FROM user_access_days a
                        WHERE a.user_id = u.id) a
                """.formatted(ACTIVE, LAST_30_DAYS) + where + order + " LIMIT ? OFFSET ?",
                (rs, i) -> new AdminUserRow(rs.getObject("id", UUID.class), rs.getString("email"),
                        instant(rs.getTimestamp("created_at")), rs.getString("plan"), rs.getString("status"),
                        rs.getString("source"), instant(rs.getTimestamp("current_period_end")), rs.getBoolean("active"),
                        instant(rs.getTimestamp("last_access_at")), rs.getLong("accesses30d"), rs.getLong("active_days30d")),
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

    public AdminMetricsResponse.Usage usageMetrics() {
        return jdbc.queryForObject("""
                WITH last AS (
                    SELECT a.user_id, max(a.day) AS last_day, max(a.last_at) AS last_at
                      FROM user_access_days a GROUP BY a.user_id
                )
                SELECT count(*) FILTER (WHERE l.last_day = %1$s) AS today,
                       count(*) FILTER (WHERE l.last_day > %1$s - 7) AS d7,
                       count(*) FILTER (WHERE l.last_day > %1$s - 30) AS d30,
                       count(*) FILTER (WHERE %2$s AND COALESCE(l.last_at, u.created_at) < now() - interval '14 days') AS idle,
                       (SELECT count(DISTINCT a.user_id)
                          FROM user_access_days a JOIN users pu ON pu.id = a.user_id AND pu.role = 'USER'
                         WHERE a.day > %1$s - 14 AND a.day <= %1$s - 7) AS previous7d
                  FROM users u
                  LEFT JOIN subscriptions s ON s.user_id = u.id
                  LEFT JOIN last l ON l.user_id = u.id
                 WHERE u.role = 'USER'
                """.formatted(TODAY_SP, ACTIVE),
                (rs, i) -> new AdminMetricsResponse.Usage(rs.getLong("today"), rs.getLong("d7"),
                        rs.getLong("d30"), rs.getLong("idle"), rs.getLong("previous7d"), dailyUsage()));
    }

    /** Uma linha por dia dos últimos 30 (inclui hoje), com zero nos dias sem uso. */
    private List<AdminMetricsResponse.DailyUsage> dailyUsage() {
        return jdbc.query("""
                SELECT d.day, count(a.user_id) AS users
                  FROM generate_series(%1$s - 29, %1$s, interval '1 day') AS d(day)
                  LEFT JOIN user_access_days a ON a.day = d.day::date
                       AND EXISTS (SELECT 1 FROM users u WHERE u.id = a.user_id AND u.role = 'USER')
                 GROUP BY d.day
                 ORDER BY d.day
                """.formatted(TODAY_SP),
                (rs, i) -> new AdminMetricsResponse.DailyUsage(rs.getDate("day").toLocalDate(), rs.getLong("users")));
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
