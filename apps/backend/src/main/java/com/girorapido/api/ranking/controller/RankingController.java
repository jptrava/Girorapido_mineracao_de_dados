package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingDetailResponse;
import com.girorapido.api.ranking.dto.RankingResponse;
import com.girorapido.api.ranking.service.RankingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Ranking", description = "Endpoints de consulta ao ranking e estatísticas de veículos")
@RestController
@RequestMapping("/ranking")
public class RankingController {

    private final RankingService rankingService;

    public RankingController(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @Operation(summary = "Listar ranking", description = "Retorna a listagem paginada do ranking de veículos por região e período")
    @GetMapping
    public RankingResponse getRanking(
            @Parameter(description = "Sigla da região/UF dos anúncios (ex: SP, RJ, MG)", example = "SP", required = true)
            @RequestParam String region,

            @Parameter(description = "Período das métricas", example = "CURRENT")
            @RequestParam(defaultValue = "CURRENT") PeriodType period,

            @Parameter(description = "Número da página (base 0)", example = "0")
            @RequestParam(defaultValue = "0") int page,

            @Parameter(description = "Quantidade de itens por página", example = "20")
            @RequestParam(defaultValue = "20") int size
    ) {
        return rankingService.getRanking(
                region,
                period,
                page,
                size
        );
    }

    @Operation(summary = "Detalhes do veículo no ranking", description = "Retorna métricas detalhadas de um modelo de veículo em uma determinada região")
    @GetMapping("/details")
    public RankingDetailResponse getRankingDetail(
            @Parameter(description = "Sigla da região/UF dos anúncios (ex: SP, RJ, MG)", example = "SP", required = true)
            @RequestParam String region,

            @Parameter(description = "Modelo normalizado do veículo (ex: HONDA CIVIC, ONIX)", example = "HONDA CIVIC", required = true)
            @RequestParam String model
    ) {
        return rankingService.getDetail(
                region,
                model
        );
    }
}