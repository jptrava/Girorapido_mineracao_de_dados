package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingDetailResponse;
import com.girorapido.api.ranking.dto.RankingResponse;
import com.girorapido.api.ranking.service.RankingService;
import io.swagger.v3.oas.annotations.Operation;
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
            @RequestParam String region,
            @RequestParam(defaultValue = "CURRENT") PeriodType period,
            @RequestParam(defaultValue = "0") int page,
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
            @RequestParam String region,
            @RequestParam String model
    ) {
        return rankingService.getDetail(
                region,
                model
        );
    }
}