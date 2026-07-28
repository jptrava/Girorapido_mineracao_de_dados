using System;
using GiroRapido.Domain.Entities;

namespace GiroRapido.Application.Common.Interfaces;

public interface ITimeToSellCalculatorService
{
    TimeToSellResult Calculate(DealerListing listing, DateTime evaluationDate);
    bool IsGhostListing(DealerListing listing, DateTime evaluationDate, int ghostThresholdDays = 60);
    bool IsTooFastRemoval(DealerListing listing, DateTime soldDate);
}

public record TimeToSellResult(
    int DaysOnLot,
    bool IsValidForMetrics,
    bool IsGhost
);
