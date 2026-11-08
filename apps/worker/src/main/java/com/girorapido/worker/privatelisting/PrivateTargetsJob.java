package com.girorapido.worker.privatelisting;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Escolhe os alvos da semana: os {@code topN} modelo + ano de maior {@code ranking_score} em cada UF de
 * {@code OLX_UFS} (linha da UF inteira, 30 dias). É a lista que o scraper busca na OLX.
 *
 * <p>Substitui {@code private_targets} inteira e, na mesma transação, apaga os anúncios dos alvos que
 * saíram. Sem nenhum candidato (métricas vazias = falha a montante) não toca em nada.
 */
@Component
public class PrivateTargetsJob {

    private static final Logger logger = LoggerFactory.getLogger(PrivateTargetsJob.class);
    private static final Pattern UF = Pattern.compile("[A-Z]{2}");

    private final JdbcTemplate jdbc;
    private final List<String> ufs;
    private final int topN;

    public PrivateTargetsJob(JdbcTemplate jdbc,
                             @Value("${app.olx.ufs:SP}") String ufs,
                             @Value("${app.olx.top-n:30}") int topN) {
        this.jdbc = jdbc;
        this.ufs = Arrays.stream(ufs.split(",")).map(String::trim).map(String::toUpperCase).filter(s -> !s.isEmpty()).toList();
        this.topN = topN;
        if (this.ufs.isEmpty() || !this.ufs.stream().allMatch(u -> UF.matcher(u).matches())) {
            throw new IllegalStateException("OLX_UFS inválido (esperado siglas separadas por vírgula): " + ufs);
        }
    }

    /** Toda segunda às 05:00 (antes da busca semanal do scraper, 06:00). */
    @Scheduled(cron = "${app.olx.targets-cron:0 0 5 * * MON}")
    @Transactional
    public void refreshWeekly() {
        refresh();
    }

    /** Primeiro deploy: sem lista, o scraper não roda até a próxima segunda. Roda 5 min após o boot, só se estiver vazia. */
    @Scheduled(initialDelayString = "PT5M", fixedDelayString = "P365D")
    @Transactional
    public void refreshIfEmpty() {
        Integer count = jdbc.queryForObject("SELECT count(*) FROM private_targets", Integer.class);
        if (count != null && count == 0) {
            refresh();
        }
    }

    private void refresh() {
        String placeholders = String.join(",", ufs.stream().map(u -> "?").toList());
        List<Object> args = new java.util.ArrayList<>(ufs);
        args.add(topN);

        List<Object[]> targets = jdbc.query("""
                SELECT state, normalized_model, vehicle_year, rn FROM (
                    SELECT state, normalized_model, vehicle_year,
                           ROW_NUMBER() OVER (PARTITION BY state
                               ORDER BY ranking_score DESC, sold_count DESC, normalized_model, vehicle_year) AS rn
                      FROM model_market_metrics
                     WHERE city = '' AND period_days = 30 AND vehicle_year > 0 AND ranking_score > 0
                       AND state IN (%s)
                ) ranked
                WHERE rn <= ?
                ORDER BY state, rn
                """.formatted(placeholders),
                (rs, i) -> new Object[]{rs.getString(1), rs.getString(2), rs.getInt(3), rs.getInt(4)},
                args.toArray());

        if (targets.isEmpty()) {
            logger.warn("PrivateTargetsJob: nenhum candidato em model_market_metrics (UFs={}); alvos anteriores mantidos.", ufs);
            return;
        }

        Timestamp selectedAt = Timestamp.from(Instant.now());
        jdbc.update("DELETE FROM private_targets");
        jdbc.batchUpdate("""
                INSERT INTO private_targets (state, normalized_model, vehicle_year, rank, selected_at)
                VALUES (?, ?, ?, ?, ?)
                """, targets.stream().map(t -> new Object[]{t[0], t[1], t[2], t[3], selectedAt}).toList());

        int dropped = jdbc.update("""
                DELETE FROM private_listings l
                 WHERE NOT EXISTS (SELECT 1 FROM private_targets t
                                    WHERE t.state = l.state AND t.normalized_model = l.normalized_model
                                      AND t.vehicle_year = l.vehicle_year)
                """);
        logger.info("PrivateTargetsJob: {} alvos em {}; {} anúncios de alvos que saíram foram apagados.",
                targets.size(), ufs, dropped);
    }
}
