using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;

namespace GiroRapido.Application.GiroMetrics.Queries.CalculateGiroScore;

public class CalculateGiroScoreQueryHandler : IQueryHandler<CalculateGiroScoreQuery, CalculateGiroScoreResultDto>
{
    private readonly IDealerListingRepository _dealerListingRepository;
    private readonly IFleetProvider _fleetProvider;
    private readonly ITimeToSellCalculatorService _timeToSellCalculator;

    public CalculateGiroScoreQueryHandler(
        IDealerListingRepository dealerListingRepository,
        IFleetProvider fleetProvider,
        ITimeToSellCalculatorService timeToSellCalculator)
    {
        _dealerListingRepository = dealerListingRepository;
        _fleetProvider = fleetProvider;
        _timeToSellCalculator = timeToSellCalculator;
    }

    public async ValueTask<CalculateGiroScoreResultDto> Handle(CalculateGiroScoreQuery query, CancellationToken cancellationToken)
    {
        if (query.RegionDDD < 11 || query.RegionDDD > 99)
            throw new ArgumentOutOfRangeException(nameof(query.RegionDDD), "DDD da região é inválido.");

        var activeListings = await _dealerListingRepository.GetActiveByRegionAndModelAsync(query.RegionDDD, query.VehicleModelId, cancellationToken);
        var soldListings = await _dealerListingRepository.GetSoldByRegionAndModelAsync(query.RegionDDD, query.VehicleModelId, 30, cancellationToken);
        var fleetCount = await _fleetProvider.GetFleetCountAsync(query.RegionDDD, query.VehicleModelId, cancellationToken);

        int activeSupplyCount = activeListings.Count;
        int salesVolume30d = soldListings.Count;

        double timeToSellDays = 30.0;
        if (soldListings.Any())
        {
            var validDays = soldListings
                .Select(l => _timeToSellCalculator.Calculate(l, l.LastSeenAt))
                .Where(r => r.IsValidForMetrics)
                .Select(r => (double)r.DaysOnLot)
                .ToList();

            if (validDays.Any())
            {
                timeToSellDays = validDays.Average();
            }
            else
            {
                timeToSellDays = 60.0;
            }
        }

        decimal salesScore = Math.Min(40.0m, salesVolume30d * 20.0m);
        decimal speedScore = Math.Max(0.0m, (60.0m - (decimal)timeToSellDays) * 0.8m);
        decimal fleetScore = Math.Min(20.0m, (fleetCount / 250.0m));

        decimal rawScore = salesScore + speedScore + fleetScore;
        decimal giroScore = Math.Round(Math.Clamp(rawScore, 0.0m, 100.0m), 1);

        string recommendationTag = giroScore switch
        {
            >= 75.0m => "HOT_BUY",
            >= 50.0m => "GOOD_GIRO",
            _        => "SLOW_GIRO"
        };

        return new CalculateGiroScoreResultDto(
            query.RegionDDD,
            query.VehicleModelId,
            giroScore,
            timeToSellDays,
            activeSupplyCount,
            salesVolume30d,
            fleetCount,
            recommendationTag
        );
    }
}
