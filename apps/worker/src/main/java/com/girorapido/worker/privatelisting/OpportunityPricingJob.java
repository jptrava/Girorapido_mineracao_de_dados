package com.girorapido.worker.privatelisting;

import com.girorapido.worker.privatelisting.fipe.FipeClient.FipeUnavailableException;
import com.girorapido.worker.privatelisting.fipe.FipeReferenceService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

/**
 * Preenche o preço de referência dos particulares: o <b>preço FIPE da versão</b> (docs: a margem de
 * oportunidade é FIPE − preço do anúncio). Sem casamento certo com a FIPE o anúncio fica sem referência
 * ({@code reference_price} nulo) e não aparece na lista; nunca se usa média de modelo + ano.
 *
 * <p>Não é transacional de propósito: faz chamadas HTTP à FIPE, e cada versão distinta é um UPDATE próprio.
 * Se a FIPE falhar no meio, o que ainda não foi tratado fica como estava.
 *
 * <p>{@code reference_mileage} (km mediana das vendas das lojas no modelo + ano + UF) é só para comparação
 * na tela e não entra na margem; {@code reference_count} fica nulo, porque a FIPE não tem contagem de vendas.
 */
@Component
public class OpportunityPricingJob {

    private static final Logger logger = LoggerFactory.getLogger(OpportunityPricingJob.class);

    /** Vendas mínimas das lojas para exibir a km mediana de comparação. */
    static final int MIN_MILEAGE_SALES = 3;

    private final JdbcTemplate jdbc;
    private final FipeReferenceService fipe;

    public OpportunityPricingJob(JdbcTemplate jdbc, FipeReferenceService fipe) {
        this.jdbc = jdbc;
        this.fipe = fipe;
    }

    /** Todo dia às 07:00, depois da busca semanal do scraper (segunda 06:00). */
    @Scheduled(cron = "${app.olx.pricing-cron:0 0 7 * * *}")
    public void priceDaily() {
        run();
    }

    /** Depois de um deploy, não espera o dia seguinte: roda 10 min após o boot. */
    @Scheduled(initialDelayString = "PT10M", fixedDelayString = "P365D")
    public void priceAfterBoot() {
        run();
    }

    /** @return quantidade de versões distintas com referência FIPE */
    int run() {
        updateMileageReference();

        List<VersionKey> keys = jdbc.query("""
                SELECT DISTINCT brand, version, vehicle_year, attributes->>'fuel' AS fuel
                  FROM private_listings
                 WHERE status = 'ACTIVE' AND version IS NOT NULL
                """, (rs, i) -> new VersionKey(rs.getString("brand"), rs.getString("version"),
                rs.getInt("vehicle_year"), rs.getString("fuel")));

        int priced = 0;
        for (VersionKey key : keys) {
            Optional<BigDecimal> price;
            try {
                price = fipe.referencePrice(key.brand(), key.version(), key.year(), key.fuel());
            } catch (FipeUnavailableException e) {
                logger.warn("FIPE indisponível ({}); rodada interrompida após {} de {} versões. O restante fica como estava.",
                        e.getMessage(), priced, keys.size());
                return priced;
            }
            jdbc.update("""
                    UPDATE private_listings
                       SET reference_price = ?, reference_count = NULL, updated_at = now()
                     WHERE status = 'ACTIVE' AND brand = ? AND version = ? AND vehicle_year = ?
                       AND attributes->>'fuel' IS NOT DISTINCT FROM ?
                    """, price.orElse(null), key.brand(), key.version(), key.year(), key.fuel());
            if (price.isPresent()) {
                priced++;
            }
        }
        logger.info("OpportunityPricingJob: {} de {} versões com preço FIPE; as demais ficam sem referência e fora da lista.",
                priced, keys.size());
        return priced;
    }

    /** Km mediana das vendas das lojas (30 dias, mesmo modelo + ano + UF); nulo com menos de {@value #MIN_MILEAGE_SALES} vendas. */
    private void updateMileageReference() {
        jdbc.update("""
                UPDATE private_listings p
                   SET reference_mileage = (
                       SELECT CASE WHEN count(*) >= ? THEN percentile_cont(0.5) WITHIN GROUP (ORDER BY l.mileage)::int END
                         FROM listings l
                        WHERE l.is_ghost = false AND l.status = 'SOLD' AND l.mileage IS NOT NULL
                          AND l.sold_at >= now() - INTERVAL '30 days'
                          AND l.normalized_model = p.normalized_model
                          AND l.vehicle_year = p.vehicle_year AND l.state = p.state)
                 WHERE p.status = 'ACTIVE'
                """, MIN_MILEAGE_SALES);
    }

    private record VersionKey(String brand, String version, int year, String fuel) {}
}
