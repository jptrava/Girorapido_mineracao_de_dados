using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Queries.GetGiroMetrics;

public class GetGiroMetricsQueryHandler : IQueryHandler<GetGiroMetricsQuery, IReadOnlyList<GiroMetricDto>>
{
    private readonly IGiroMetricRepository _giroMetricRepository;

    public GetGiroMetricsQueryHandler(IGiroMetricRepository giroMetricRepository)
    {
        _giroMetricRepository = giroMetricRepository;
    }

    public async ValueTask<IReadOnlyList<GiroMetricDto>> Handle(GetGiroMetricsQuery query, CancellationToken cancellationToken)
    {
        var metrics = await _giroMetricRepository.GetByLocationAndModelAsync(
            regionDDD: query.RegionDDD,
            city: query.City,
            neighborhood: query.Neighborhood,
            vehicleModelId: query.VehicleModelId,
            cancellationToken: cancellationToken
        );

        return metrics.Select(m => new GiroMetricDto(
            Id: m.Id,
            State: m.State,
            City: m.City,
            Neighborhood: m.Neighborhood,
            RegionDDD: m.RegionDDD,
            VehicleModelId: m.VehicleModelId,
            TimeToSellDays: m.TimeToSellDays,
            ActiveSupplyCount: m.ActiveSupplyCount,
            SalesVolume30d: m.SalesVolume30d,
            GiroScore: m.GiroScore,
            CalculatedAt: m.CalculatedAt
        )).ToList();
    }
}
