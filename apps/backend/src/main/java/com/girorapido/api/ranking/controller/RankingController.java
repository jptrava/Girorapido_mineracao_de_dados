package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.*;
import com.girorapido.api.ranking.service.OpportunityService;
import com.girorapido.api.ranking.service.RankingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Tag(name = "Ranking", description = "Consulta ao read model de giro e preço por modelo + ano (exige login)")
@RestController
@RequestMapping("/ranking")
public class RankingController {

    private final RankingService rankingService;
    private final OpportunityService opportunityService;

    public RankingController(RankingService rankingService, OpportunityService opportunityService) {
        this.rankingService = rankingService;
        this.opportunityService = opportunityService;
    }

    @Operation(
            summary = "Oportunidades de compra de particular",
            description = """
                    Anúncios de particular (OLX) dos modelos que mais giram, com desconto mínimo sobre a
                    mediana de venda das lojas. Ordem fixa: maior margem em R$ primeiro.
                    Usa só os filtros region (obrigatório), city, brand e search.
                    Com model + year: todos os anúncios daquele alvo, sem corte de desconto (brand e search são ignorados).
                    """
    )
    @GetMapping("/opportunities")
    public OpportunityResponse getOpportunities(
            @ParameterObject RankingFilters filters,

            @Parameter(description = "Modelo normalizado do alvo", example = "VOLKSWAGEN POLO")
            @RequestParam(required = false) String model,

            @Parameter(description = "Ano-modelo do alvo", example = "2021")
            @RequestParam(required = false) Integer year,

            @Parameter(description = "Página (base 0)", example = "0")
            @RequestParam(defaultValue = "0") int page,

            @Parameter(description = "Itens por página (máx. 100)", example = "20")
            @RequestParam(defaultValue = "20") int size
    ) {
        return opportunityService.getOpportunities(filters, model, year, page, size);
    }

    @Operation(
            summary = "Top 30 da semana com as oportunidades de cada modelo",
            description = "Ordem do ranking da semana; alvo sem oportunidade vem com opportunityCount = 0."
    )
    @GetMapping("/opportunities/models")
    public List<OpportunityModelResponse> getOpportunityModels(
            @Parameter(description = "UF", example = "SP", required = true) @RequestParam String region,
            @Parameter(description = "Cidade; ausente = UF inteira", example = "Campinas")
            @RequestParam(required = false) String city) {
        return opportunityService.getModels(region, city);
    }

    @Operation(summary = "Cidades com oportunidade na UF", description = "Mesmas regras da lista de oportunidades")
    @GetMapping("/opportunities/cities")
    public List<String> getOpportunityCities(
            @Parameter(description = "UF", example = "SP", required = true) @RequestParam String region) {
        return opportunityService.getCities(region);
    }

    @Operation(summary = "Marcas com oportunidade na UF", description = "Mesmas regras da lista de oportunidades")
    @GetMapping("/opportunities/brands")
    public List<String> getOpportunityBrands(
            @Parameter(description = "UF", example = "SP", required = true) @RequestParam String region) {
        return opportunityService.getBrands(region);
    }

    @Operation(
            summary = "Listar ranking",
            description = """
                    Tabela paginada do read model para UF/cidade/período. Cada linha é modelo + ano
                    (level=year, padrão) ou modelo com todos os anos (level=model).
                    Sem sortBy, ordena pelo ranking score (DESC). Métricas nulas ficam no final.
                    """
    )
    @GetMapping
    public RankingResponse getRanking(
            @ParameterObject RankingFilters filters,

            @Parameter(description = "Coluna: score | days | price | sales | new | stock | age | model | year", example = "days")
            @RequestParam(required = false) String sortBy,

            @Parameter(description = "ASC ou DESC (padrão: DESC para score, ASC para as demais)", example = "ASC")
            @RequestParam(required = false) String sortDirection,

            @Parameter(description = "Página (base 0)", example = "0")
            @RequestParam(defaultValue = "0") int page,

            @Parameter(description = "Itens por página (máx. 100)", example = "20")
            @RequestParam(defaultValue = "20") int size
    ) {
        return rankingService.getRanking(filters, sortBy, sortDirection, page, size);
    }

    @Operation(
            summary = "KPIs e matriz",
            description = """
                    Mesmos filtros da tabela, sem paginação: contagens somadas, médias ponderadas
                    (giro pelas vendas, preço pelo estoque) e os 50 pontos de maior score para a matriz.
                    """
    )
    @GetMapping("/overview")
    public RankingOverviewResponse getOverview(@ParameterObject RankingFilters filters) {
        return rankingService.getOverview(filters);
    }

    @Operation(
            summary = "Detalhe de uma linha do ranking",
            description = """
                    Métricas da linha, faixa de preço, até 50 anúncios ativos (mais baratos primeiro)
                    e os outros anos do mesmo modelo. year=0 = todos os anos.
                    """
    )
    @GetMapping("/details")
    public RankingDetailResponse getRankingDetail(
            @Parameter(description = "UF", example = "SP", required = true)
            @RequestParam String region,

            @Parameter(description = "Modelo normalizado", example = "HONDA CIVIC", required = true)
            @RequestParam String model,

            @Parameter(description = "Ano-modelo; 0 = todos os anos", example = "2021", required = true)
            @RequestParam int year,

            @Parameter(description = "Cidade; ausente = UF inteira", example = "Campinas")
            @RequestParam(required = false) String city,

            @Parameter(description = "LAST_30_DAYS ou LAST_7_DAYS", example = "LAST_30_DAYS")
            @RequestParam(defaultValue = "LAST_30_DAYS") PeriodType period
    ) {
        return rankingService.getDetail(region, model, year, city, period);
    }

    @Operation(summary = "Cidades com dados na UF", description = "Ex: [\"Campinas\", \"São Paulo\"]")
    @GetMapping("/cities")
    public List<String> getCities(
            @Parameter(description = "UF", example = "SP", required = true) @RequestParam String region) {
        return rankingService.getCities(region);
    }

    @Operation(summary = "Marcas com dados na UF", description = "Ex: [\"FIAT\", \"HONDA\"]")
    @GetMapping("/brands")
    public List<String> getBrands(
            @Parameter(description = "UF", example = "SP", required = true) @RequestParam String region) {
        return rankingService.getBrands(region);
    }
}
