using System;

namespace GiroRapido.Application.GiroMetrics.Queries.CalculateGiroScore;

public record CalculateGiroScoreResultDto(
    int RegionDDD,
    Guid VehicleModelId,
    decimal GiroScore,
    double TimeToSellDays,
    int ActiveSupplyCount,
    int SalesVolume30d,
    int FleetCount,
    string RecommendationTag
);
