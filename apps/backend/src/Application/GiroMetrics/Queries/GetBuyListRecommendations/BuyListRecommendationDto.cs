using System;

namespace GiroRapido.Application.GiroMetrics.Queries.GetBuyListRecommendations;

public record BuyListRecommendationDto(
    Guid VehicleModelId,
    string Brand,
    string Model,
    string Version,
    int ModelYear,
    string FipeCode,
    decimal GiroScore,
    double TimeToSellDays,
    int ActiveSupplyCount,
    int SalesVolume30d,
    string RecommendationTag
);
