using System.Collections.Generic;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Queries.GetBuyListRecommendations;

public record GetBuyListRecommendationsQuery(
    int RegionDDD,
    int Limit = 20,
    string? City = null
) : IQuery<IReadOnlyList<BuyListRecommendationDto>>;
