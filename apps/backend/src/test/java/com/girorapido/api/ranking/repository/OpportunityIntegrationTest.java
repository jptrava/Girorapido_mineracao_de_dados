package com.girorapido.api.ranking.repository;

import com.girorapido.api.ranking.dto.OpportunityItemResponse;
import com.girorapido.api.ranking.dto.OpportunityResponse;
import com.girorapido.api.ranking.dto.RankingFilters;
import com.girorapido.api.ranking.service.OpportunityService;
import org.junit.jupiter.api.BeforeEach;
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

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Regras da lista de oportunidades contra Postgres real, schema via Flyway. */
@DataJpaTest
@Testcontainers(disabledWithoutDocker = true)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(OpportunityService.class)
@DisplayName("Oportunidades — integração (Postgres)")
class OpportunityIntegrationTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired OpportunityService service;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach
    void seed() {
        target("VOLKSWAGEN POLO", 2021);
        target("HONDA CIVIC", 2020);

        //       id            modelo             ano   cidade      preço    referência (FIPE)
        listing("margem-20",  "VOLKSWAGEN POLO", 2021, "Campinas", "80000", "100000");
        listing("margem-30",  "HONDA CIVIC",     2020, "Santos",   "70000", "100000");
        listing("desconto-40",  "VOLKSWAGEN POLO", 2021, "Campinas", "60000", "100000");
        listing("limite-10",  "VOLKSWAGEN POLO", 2021, "Campinas", "90000", "100000");
        listing("desconto-9", "VOLKSWAGEN POLO", 2021, "Campinas", "91000", "100000");
        listing("fora-alvo",  "FIAT UNO",        2015, "Campinas", "20000", "100000");
        listing("outro-ano",  "HONDA CIVIC",     2019, "Campinas", "20000", "100000");
        listing("sem-ref",    "VOLKSWAGEN POLO", 2021, "Campinas", "20000", null);

        listing("removido",   "VOLKSWAGEN POLO", 2021, "Campinas", "50000", "100000");
        jdbc.update("UPDATE private_listings SET status = 'REMOVED', removed_at = now() WHERE external_id = 'removido'");
        listing("antigo",     "VOLKSWAGEN POLO", 2021, "Campinas", "50000", "100000");
        jdbc.update("UPDATE private_listings SET last_seen_at = now() - interval '97 hours', first_seen_at = now() - interval '200 hours' WHERE external_id = 'antigo'");
    }

    @Test
    @DisplayName("aplica as regras e ordena pela maior margem em R$")
    void rulesAndOrder() {
        assertThat(ids(filters(null, null, null))).containsExactly("desconto-40", "margem-30", "margem-20", "limite-10");
    }

    @Test
    @DisplayName("calcula a margem em R$ e em %")
    void margin() {
        OpportunityItemResponse top = service.getOpportunities(filters(null, null, null), 0, 20).content().get(0);

        assertThat(top.marginValue()).isEqualByComparingTo("40000");
        assertThat(top.marginPercent()).isEqualByComparingTo("40.0");
        assertThat(top.verify()).isTrue(); // 40% acima do limite de 35%: pode ser golpe ou erro de digitação

        OpportunityItemResponse second = service.getOpportunities(filters(null, null, null), 0, 20).content().get(1);
        assertThat(second.marginPercent()).isEqualByComparingTo("30.0");
        assertThat(second.verify()).isFalse();
        assertThat(top.neighborhood()).isEqualTo("Centro");
    }

    @Test
    @DisplayName("traz foto, leilão, quitado, giro e posição; sem dado fica nulo")
    void cardFields() {
        jdbc.update("""
                UPDATE private_listings
                   SET image_url = 'https://img.olx.com.br/a.webp',
                       attributes = '{"hasAuction": true, "isSettled": false}'
                 WHERE external_id = 'desconto-40'
                """);
        jdbc.update("""
                INSERT INTO model_market_metrics (normalized_model, vehicle_year, state, city, period_days, brand,
                    active_count, new_count, sold_count, median_days_on_lot, ranking_score, updated_at)
                VALUES ('VOLKSWAGEN POLO', 2021, 'SP', '', 30, 'VOLKSWAGEN', 10, 1, 8, 12.5, 90, now())
                """);

        List<OpportunityItemResponse> items = service.getOpportunities(filters(null, null, null), 0, 20).content();
        OpportunityItemResponse polo = items.get(0);
        assertThat(polo.imageUrl()).isEqualTo("https://img.olx.com.br/a.webp");
        assertThat(polo.hasAuction()).isTrue();
        assertThat(polo.isSettled()).isFalse();
        assertThat(polo.medianDaysOnLot()).isEqualByComparingTo("12.5");
        assertThat(polo.rank()).isEqualTo(1);

        OpportunityItemResponse civic = items.get(1);
        assertThat(civic.imageUrl()).isNull();
        assertThat(civic.hasAuction()).isNull();
        assertThat(civic.medianDaysOnLot()).isNull();
    }

    @Test
    @DisplayName("cidades e marcas seguem as regras da lista")
    void citiesAndBrands() {
        assertThat(service.getCities("SP")).containsExactly("Campinas", "Santos");
        assertThat(service.getBrands("SP")).containsExactly("HONDA", "VOLKSWAGEN");
    }

    @Test
    @DisplayName("covered diferencia UF sem coleta de UF sem oportunidade")
    void covered() {
        assertThat(service.getOpportunities(filters(null, null, null), 0, 20).covered()).isTrue();
        assertThat(service.getOpportunities(filters("Inexistente", null, null), 0, 20).covered()).isTrue();
        assertThat(service.getOpportunities(new RankingFilters("RJ", null, null, null, null, null,
                null, null, null, null, null, null, null), 0, 20).covered()).isFalse();
    }

    @Test
    @DisplayName("modelo selecionado traz todos os anúncios com referência, sem corte de desconto")
    void modelListings() {
        OpportunityResponse polo = service.getOpportunities(filters(null, null, null), "VOLKSWAGEN POLO", 2021, 0, 50);

        assertThat(polo.content()).extracting(OpportunityItemResponse::externalId)
                .containsExactly("desconto-40", "margem-20", "limite-10", "desconto-9");
        assertThat(service.getOpportunities(filters(null, null, null), "FIAT UNO", 2015, 0, 50).content()).isEmpty();
        assertThatThrownBy(() -> service.getOpportunities(filters(null, null, null), "VOLKSWAGEN POLO", null, 0, 50))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    @DisplayName("modelos do top 30 trazem quantidade e melhor margem; sem oportunidade vem zerado")
    void models() {
        target("FIAT ARGO", 2022);

        var models = service.getModels("SP", null);
        assertThat(models).hasSize(3);
        var polo = models.stream().filter(m -> m.normalizedModel().equals("VOLKSWAGEN POLO")).findFirst().orElseThrow();
        assertThat(polo.opportunityCount()).isEqualTo(3);
        assertThat(polo.bestMargin()).isEqualByComparingTo("40000");
        var argo = models.stream().filter(m -> m.normalizedModel().equals("FIAT ARGO")).findFirst().orElseThrow();
        assertThat(argo.opportunityCount()).isZero();
        assertThat(argo.bestMargin()).isNull();
        assertThat(argo.noReference()).isFalse();
        assertThat(polo.noReference()).isFalse();

        target("FIAT MOBI", 2023);
        listing("mobi-sem-fipe", "FIAT MOBI", 2023, "Campinas", "70000", null);
        assertThat(service.getModels("SP", null).stream().filter(m -> m.normalizedModel().equals("FIAT MOBI"))
                .findFirst().orElseThrow().noReference()).isTrue();

        var santos = service.getModels("SP", "Santos");
        assertThat(santos.stream().filter(m -> m.normalizedModel().equals("HONDA CIVIC")).findFirst().orElseThrow()
                .opportunityCount()).isEqualTo(1);
        assertThat(service.getModels("RJ", null)).isEmpty();
    }

    @Test
    @DisplayName("filtra por cidade, marca e busca de modelo + ano; outra UF fica fora")
    void filtersApply() {
        assertThat(ids(filters("Santos", null, null))).containsExactly("margem-30");
        assertThat(ids(filters(null, "honda", null))).containsExactly("margem-30");
        assertThat(ids(filters(null, null, "polo 2021"))).containsExactly("desconto-40", "margem-20", "limite-10");
        assertThat(service.getOpportunities(new RankingFilters("RJ", null, null, null, null, null,
                null, null, null, null, null, null, null), 0, 20).totalElements()).isZero();
    }

    @Test
    @DisplayName("pagina mantendo a ordem e rejeita UF inválida")
    void pagination() {
        OpportunityResponse second = service.getOpportunities(filters(null, null, null), 1, 3);
        assertThat(second.totalElements()).isEqualTo(4);
        assertThat(second.totalPages()).isEqualTo(2);
        assertThat(second.content()).extracting(OpportunityItemResponse::externalId).containsExactly("limite-10");
        assertThatThrownBy(() -> service.getOpportunities(new RankingFilters("XX", null, null, null, null, null,
                null, null, null, null, null, null, null), 0, 20)).isInstanceOf(IllegalArgumentException.class);
    }

    private List<String> ids(RankingFilters filters) {
        return service.getOpportunities(filters, 0, 20).content().stream()
                .map(OpportunityItemResponse::externalId).toList();
    }

    private static RankingFilters filters(String city, String brand, String search) {
        return new RankingFilters("SP", city, null, null, search, brand,
                null, null, null, null, null, null, null);
    }

    private void target(String model, int year) {
        jdbc.update("INSERT INTO private_targets (state, normalized_model, vehicle_year, rank, selected_at) VALUES ('SP', ?, ?, 1, now())",
                model, year);
    }

    private void listing(String id, String model, int year, String city, String price, String reference) {
        jdbc.update("""
                INSERT INTO private_listings (id, external_id, brand, normalized_model, vehicle_year, state, city,
                    neighborhood, price, original_url, first_seen_at, last_seen_at, reference_price)
                VALUES (gen_random_uuid(), ?, split_part(?, ' ', 1), ?, ?, 'SP', ?, 'Centro', CAST(? AS numeric),
                        'https://www.olx.com.br/x', now() - interval '2 days', now(), CAST(? AS numeric))
                """, id, model, model, year, city, price, reference);
    }
}
