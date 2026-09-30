package com.girorapido.worker.job;

import com.girorapido.worker.entity.DealerListing;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("GiroEngineJob.aggregate – janelas de 7d e 30d")
class GiroEngineAggregationTest {

    private static final Instant NOW = Instant.parse("2026-06-15T10:00:00Z");
    private static final GiroEngineJob.MetricKey GOL = new GiroEngineJob.MetricKey("VW GOL", "SP");

    private static int seq;

    /** Anúncio que entrou há {@code daysOnLot + soldDaysAgo} dias e vendeu há {@code soldDaysAgo} dias. */
    private static DealerListing sold(int daysOnLot, int soldDaysAgo, String price) {
        Instant soldAt = NOW.minus(soldDaysAgo, ChronoUnit.DAYS);
        DealerListing l = DealerListing.create("id-" + seq++, "olx", "VW GOL", new BigDecimal(price), "SP",
                soldAt.minus(daysOnLot, ChronoUnit.DAYS));
        l.markSold(soldAt);
        return l;
    }

    private static DealerListing active(String price) {
        return DealerListing.create("id-" + seq++, "olx", "VW GOL", new BigDecimal(price), "SP", NOW.minus(3, ChronoUnit.DAYS));
    }

    private static MetricAccumulator aggregate(DealerListing... listings) {
        return GiroEngineJob.aggregate(List.of(listings), NOW).get(GOL);
    }

    @Test
    @DisplayName("venda de 3 dias atrás conta nas duas janelas; de 20 dias, só na de 30d")
    void salesSplitByWindow() {
        MetricAccumulator m = aggregate(sold(10, 3, "40000"), sold(5, 20, "40000"));

        assertThat(m.last7Days().sold()).isEqualTo(1);
        assertThat(m.last7Days().averageDaysOnLot()).isEqualByComparingTo("10.00");
        assertThat(m.last30Days().sold()).isEqualTo(2);
        assertThat(m.last30Days().averageDaysOnLot()).isEqualByComparingTo("7.50");
    }

    @Test
    @DisplayName("venda com mais de 30 dias não afeta média, volume nem preço")
    void oldSalesAreIgnored() {
        MetricAccumulator m = aggregate(sold(2, 5, "30000"), sold(300, 45, "90000"));

        assertThat(m.last30Days().sold()).isEqualTo(1);
        assertThat(m.last30Days().averageDaysOnLot()).isEqualByComparingTo("2.00");
        assertThat(m.avgPrice()).isEqualByComparingTo("30000.00");
    }

    @Test
    @DisplayName("modelo só com vendas antigas não gera métrica (a linha é removida no job)")
    void onlyOldSales_noMetric() {
        Map<GiroEngineJob.MetricKey, MetricAccumulator> metrics =
                GiroEngineJob.aggregate(List.of(sold(10, 31, "40000")), NOW);

        assertThat(metrics).isEmpty();
    }

    @Test
    @DisplayName("ghost e duração negativa são descartados")
    void ghostAndNegativeDurationIgnored() {
        DealerListing ghost = sold(4, 1, "40000");
        ghost.markGhost();
        DealerListing negative = sold(-2, 1, "40000");

        MetricAccumulator m = aggregate(ghost, negative, active("50000"));

        assertThat(m.last30Days().sold()).isZero();
        assertThat(m.activeListingsCount()).isEqualTo(1);
        assertThat(m.avgPrice()).isEqualByComparingTo("50000.00");
    }

    @Test
    @DisplayName("score por janela = vendas / (média + 5); sem vendas → 0 e média nula")
    void rankingScorePerWindow() {
        MetricAccumulator m = aggregate(sold(10, 3, "40000"), sold(5, 20, "40000"));

        assertThat(m.last7Days().rankingScore()).isEqualByComparingTo("0.0667");  // 1 / (10 + 5)
        assertThat(m.last30Days().rankingScore()).isEqualByComparingTo("0.1600"); // 2 / (7.5 + 5)

        MetricAccumulator noSales = aggregate(active("50000"));
        assertThat(noSales.last7Days().rankingScore()).isEqualByComparingTo("0");
        assertThat(noSales.last7Days().averageDaysOnLot()).isNull();
    }
}
