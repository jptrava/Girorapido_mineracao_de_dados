using System;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Queries.CalculateGiroScore;

public record CalculateGiroScoreQuery(
    int RegionDDD,
    Guid VehicleModelId,
    string? City = null
) : IQuery<CalculateGiroScoreResultDto>;
