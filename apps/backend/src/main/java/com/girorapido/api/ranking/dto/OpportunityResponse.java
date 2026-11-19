package com.girorapido.api.ranking.dto;

import java.util.List;

/** {@code covered} = a coleta de particular cobre a UF; falso distingue "sem coleta" de "sem oportunidade agora". */
public record OpportunityResponse(
        List<OpportunityItemResponse> content,
        int page,
        int size,
        long totalElements,
        int totalPages,
        boolean covered
) {}
