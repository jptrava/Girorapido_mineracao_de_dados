package com.girorapido.worker.metrics;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.interceptor.TransactionAspectSupport;

/**
 * Reconstrói o read model {@code model_market_metrics} (definições em docs/dados.md, seções 1.5 e 2.10).
 *
 * <p>Rodada = {@code DELETE} + {@code INSERT … SELECT} na mesma transação: o backend continua lendo
 * a versão anterior até o commit (MVCC). Se a base elegível vier vazia (ingestão parada, tabela
 * truncada), a rodada faz rollback e preserva as últimas métricas válidas.
 *
 * <p>Linhas geradas por {@code GROUPING SETS}:
 * <ul>
 *   <li>{@code city = ''} → UF inteira (inclui anúncios sem cidade);</li>
 *   <li>{@code vehicle_year = 0} → todos os anos do modelo (nível modelo do dashboard).</li>
 * </ul>
 */
@Component
public class GiroEngineJob {

    private static final Logger logger = LoggerFactory.getLogger(GiroEngineJob.class);

    static final String DELETE_SQL = "DELETE FROM model_market_metrics";

    static final String INSERT_SQL = """
            INSERT INTO model_market_metrics (
                normalized_model, vehicle_year, state, city, period_days, brand,
                active_count, new_count, sold_count,
                avg_days_on_lot, median_days_on_lot, median_stock_age_days,
                avg_price_active, median_price_active, avg_price_sold, median_price_sold,
                ranking_score, updated_at)
            WITH base AS (                              -- universo elegível (1.5)
                SELECT l.normalized_model, l.vehicle_year, l.state, l.city, l.brand,
                       l.status, l.price, l.sold_at, l.published_at, l.last_seen_at,
                       COALESCE(l.published_at, l.first_seen_at) AS lot_start
                  FROM listings l
                 WHERE l.is_ghost = false
                   AND l.normalized_model <> 'NAO_CLASSIFICADO'
                   AND l.vehicle_year IS NOT NULL
                   AND COALESCE((l.attributes->>'auction')::boolean, false) = false  -- regra 1: exclui leilão/feirão (metadados)
                   AND (l.status = 'ACTIVE' OR l.sold_at >= now() - INTERVAL '30 days')
            ),
            facts AS (                                  -- 1 linha por anúncio por período
                SELECT b.*, p.period_days,
                       b.status = 'ACTIVE'                                         AS is_active,
                       b.lot_start >= now() - make_interval(days => p.period_days) AS is_new,
                       b.status = 'SOLD'
                         AND b.sold_at >= now() - make_interval(days => p.period_days)
                         AND b.published_at IS NOT NULL                            -- regra 2: venda só com data real de publicação
                         AND b.sold_at > b.published_at + INTERVAL '4 days'        -- regra 3: anti-feirão (descarta permanência <= 4 dias)
                         AND b.sold_at <= b.last_seen_at + INTERVAL '108 hours'    AS is_sold,  -- regra 4: saída detectada até 108 h após a última vez visto no ar
                       EXTRACT(EPOCH FROM b.sold_at - b.published_at) / 86400.0    AS days_on_lot,  -- giro 100% sobre published_at (NULL sem data)
                       EXTRACT(EPOCH FROM now() - b.lot_start) / 86400.0           AS stock_age
                  FROM base b
                 CROSS JOIN (VALUES (7::smallint), (30::smallint)) AS p(period_days)
            ),
            agg AS (
                SELECT normalized_model, state, period_days,
                       CASE WHEN GROUPING(vehicle_year) = 1 THEN 0 ELSE vehicle_year END AS vehicle_year,
                       CASE WHEN GROUPING(city) = 1 THEN '' ELSE city END               AS city,
                       GROUPING(city)                                                    AS is_state_row,
                       MAX(brand)                                                        AS brand,
                       count(*) FILTER (WHERE is_active)                                 AS active_count,
                       count(*) FILTER (WHERE is_new)                                    AS new_count,
                       count(*) FILTER (WHERE is_sold)                                   AS sold_count,
                       avg(days_on_lot) FILTER (WHERE is_sold)                           AS avg_days,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY days_on_lot) FILTER (WHERE is_sold)   AS median_days,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY stock_age)   FILTER (WHERE is_active) AS median_age,
                       avg(price) FILTER (WHERE is_active)                               AS avg_price_active,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY price) FILTER (WHERE is_active)       AS median_price_active,
                       avg(price) FILTER (WHERE is_sold)                                 AS avg_price_sold,
                       percentile_cont(0.5) WITHIN GROUP (ORDER BY price) FILTER (WHERE is_sold)         AS median_price_sold
                  FROM facts
                 GROUP BY GROUPING SETS (
                       (normalized_model, vehicle_year, state, period_days, city),  -- modelo + ano + cidade
                       (normalized_model, vehicle_year, state, period_days),        -- modelo + ano, UF inteira
                       (normalized_model, state, period_days, city),                -- modelo (todos os anos) + cidade
                       (normalized_model, state, period_days)                       -- modelo (todos os anos), UF inteira
                 )
            )
            SELECT normalized_model, vehicle_year, state, city, period_days, brand,
                   active_count, new_count, sold_count,
                   round(avg_days::numeric, 2), round(median_days::numeric, 2), round(median_age::numeric, 2),
                   round(avg_price_active, 2), round(median_price_active::numeric, 2),
                   round(avg_price_sold, 2),   round(median_price_sold::numeric, 2),
                   CASE WHEN sold_count > 0
                        THEN round(sold_count / (avg_days::numeric + 5), 4)
                        ELSE 0 END,
                   now()
              FROM agg
             WHERE NOT (is_state_row = 0 AND city IS NULL)   -- anúncio sem cidade só entra na linha da UF
               AND (active_count > 0 OR sold_count > 0)      -- regra de existência de linha (1.5)
            """;

    private final JdbcTemplate jdbcTemplate;

    public GiroEngineJob(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    /** Roda 2 min após o boot (métricas frescas após deploy/seed) e depois a cada 30 min. */
    @Scheduled(initialDelayString = "PT2M", fixedDelayString = "PT30M")
    @Transactional
    public void calculateMarketMetrics() {
        int removed = jdbcTemplate.update(DELETE_SQL);
        int inserted = jdbcTemplate.update(INSERT_SQL);

        if (inserted == 0) {
            // Base vazia indica falha a montante, não mercado vazio: preserva o read model anterior.
            TransactionAspectSupport.currentTransactionStatus().setRollbackOnly();
            logger.warn("GiroEngineJob: nenhuma linha calculada; rodada desfeita e métricas anteriores mantidas.");
            return;
        }

        logger.info("GiroEngineJob concluído. linhas={}, substituídas={}", inserted, removed);
    }
}
