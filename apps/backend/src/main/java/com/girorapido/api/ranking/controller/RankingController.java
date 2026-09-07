package com.girorapido.api.ranking.controller;

import com.girorapido.api.ranking.dto.RankingItemResponse;
import com.girorapido.api.ranking.dto.PeriodType;
import com.girorapido.api.ranking.service.RankingService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/ranking")
public class RankingController {

    private final RankingService rankingService;

    public RankingController(RankingService rankingService) {
        this.rankingService = rankingService;
    }

    @GetMapping
    public List<RankingItemResponse> getRanking(@RequestParam String region, @RequestParam(defaultValue = "CURRENT") PeriodType period) {
        return rankingService.getRanking(region, period);
    }
}