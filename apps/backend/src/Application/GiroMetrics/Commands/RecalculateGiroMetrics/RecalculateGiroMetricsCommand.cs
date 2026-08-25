using System;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Commands.RecalculateGiroMetrics;

public record RecalculateGiroMetricsCommand(int? SpecificRegionDDD = null) : ICommand<RecalculateGiroMetricsResultDto>;

public record RecalculateGiroMetricsResultDto(
    int ProcessedModelsCount,
    int CreatedMetricsCount,
    int UpdatedMetricsCount,
    TimeSpan Duration
);
