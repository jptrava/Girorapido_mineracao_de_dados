package com.girorapido.api.ranking.dto;

import java.util.List;

public record RankingResponse(
        List<RankingItemResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages
) {}