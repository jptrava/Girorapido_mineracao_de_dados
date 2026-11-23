package com.girorapido.api.access.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.util.UUID;

/** Grava o uso por conta e dia em {@code user_access_days}. */
@Repository
public class AccessRepository {

    /** Dia de uso no fuso dos lojistas, não no do servidor. */
    public static final String TODAY_SP = "(now() AT TIME ZONE 'America/Sao_Paulo')::date";

    /** Mais tempo que isso sem atividade: a próxima requisição conta como um acesso novo. */
    public static final String SESSION_GAP = "interval '30 minutes'";

    private final JdbcTemplate jdbc;

    public AccessRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Marca atividade agora; abre um acesso novo no dia se a última atividade passou do intervalo de sessão. */
    public void recordActivity(UUID userId) {
        jdbc.update("""
                INSERT INTO user_access_days (user_id, day, sessions, last_at)
                VALUES (?, %1$s, 1, now())
                ON CONFLICT (user_id, day) DO UPDATE
                   SET sessions = user_access_days.sessions
                                  + CASE WHEN now() - user_access_days.last_at > %2$s THEN 1 ELSE 0 END,
                       last_at = now()
                """.formatted(TODAY_SP, SESSION_GAP), userId);
    }
}
