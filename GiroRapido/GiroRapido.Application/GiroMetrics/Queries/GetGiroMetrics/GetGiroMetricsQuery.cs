using System;
using System.Collections.Generic;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Queries.GetGiroMetrics;

public record GetGiroMetricsQuery(
    int RegionDDD,
    Guid? VehicleModelId = null,
    string? City = null,
    string? Neighborhood = null
) : IQuery<IReadOnlyList<GiroMetricDto>>;
