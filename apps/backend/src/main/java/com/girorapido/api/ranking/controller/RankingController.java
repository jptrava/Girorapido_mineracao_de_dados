package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.dto.RankingDetailResponse;
import com.girorapido.api.ranking.dto.RankingResponse;
import com.girorapido.api.ranking.service.RankingService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/ranking")
public class RankingController {

    private final RankingService rankingService;

    public RankingController(RankingService rankingService) {
        this.rankingService = rankingService;
    }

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