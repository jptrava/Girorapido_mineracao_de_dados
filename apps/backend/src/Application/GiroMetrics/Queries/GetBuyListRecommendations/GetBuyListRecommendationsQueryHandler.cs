using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Queries.GetBuyListRecommendations;

public class GetBuyListRecommendationsQueryHandler : IQueryHandler<GetBuyListRecommendationsQuery, IReadOnlyList<BuyListRecommendationDto>>
{
    private readonly IGiroMetricRepository _giroMetricRepository;
    private readonly IVehicleModelRepository _vehicleModelRepository;

    public GetBuyListRecommendationsQueryHandler(
        IGiroMetricRepository giroMetricRepository,
        IVehicleModelRepository vehicleModelRepository)
    {
        _giroMetricRepository = giroMetricRepository;
        _vehicleModelRepository = vehicleModelRepository;
    }

    public async ValueTask<IReadOnlyList<BuyListRecommendationDto>> Handle(GetBuyListRecommendationsQuery query, CancellationToken cancellationToken)
    {
        if (query.RegionDDD < 11 || query.RegionDDD > 99)
            throw new ArgumentOutOfRangeException(nameof(query.RegionDDD), "DDD da região é inválido.");

        var limit = Math.Clamp(query.Limit, 1, 100);
        var metrics = await _giroMetricRepository.GetByLocationAndModelAsync(query.RegionDDD, query.City, cancellationToken: cancellationToken);

        var topMetrics = metrics
            .OrderByDescending(m => m.GiroScore)
            .Take(limit)
            .ToList();

        var result = new List<BuyListRecommendationDto>();

        foreach (var m in topMetrics)
        {
            var vehicleModel = await _vehicleModelRepository.GetByIdAsync(m.VehicleModelId, cancellationToken);
            if (vehicleModel == null)
                continue;

            string recommendationTag = m.GiroScore switch
            {
                >= 75.0m => "HOT_BUY",
                >= 50.0m => "GOOD_GIRO",
                _        => "SLOW_GIRO"
            };

            result.Add(new BuyListRecommendationDto(
                VehicleModelId: vehicleModel.Id,
                Brand: vehicleModel.Brand,
                Model: vehicleModel.Model,
                Version: vehicleModel.Version,
                ModelYear: vehicleModel.ModelYear,
                FipeCode: vehicleModel.FipeCode,
                GiroScore: m.GiroScore,
                TimeToSellDays: m.TimeToSellDays,
                ActiveSupplyCount: m.ActiveSupplyCount,
                SalesVolume30d: m.SalesVolume30d,
                RecommendationTag: recommendationTag
            ));
        }

        return result;
    }
}
