using System;

namespace GiroRapido.Application.GiroMetrics.Queries.GetGiroMetrics;

public record GiroMetricDto(
    Guid Id,
    string State,
    string? City,
    string? Neighborhood,
    int RegionDDD,
    Guid VehicleModelId,
    double TimeToSellDays,
    int ActiveSupplyCount,
    int SalesVolume30d,
    decimal GiroScore,
    DateTime CalculatedAt
);
