using System;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;

namespace GiroRapido.Application.Common.Services;

public class TimeToSellCalculatorService : ITimeToSellCalculatorService
{
    public TimeToSellResult Calculate(DealerListing listing, DateTime evaluationDate)
    {
        if (listing == null)
            throw new ArgumentNullException(nameof(listing));

        var timeSpan = evaluationDate - listing.FirstSeenAt;
        var totalDays = (int)Math.Max(0, timeSpan.TotalDays);

        bool isTooFast = IsTooFastRemoval(listing, evaluationDate);
        bool isGhost = IsGhostListing(listing, evaluationDate);

        bool isValidForMetrics = !isTooFast && !isGhost;

        return new TimeToSellResult(
            totalDays,
            isValidForMetrics,
            isGhost
        );
    }

    public bool IsGhostListing(DealerListing listing, DateTime evaluationDate, int ghostThresholdDays = 60)
    {
        if (listing == null)
            return false;

        var totalDays = (evaluationDate - listing.FirstSeenAt).TotalDays;
        return totalDays > ghostThresholdDays;
    }

    public bool IsTooFastRemoval(DealerListing listing, DateTime soldDate)
    {
        if (listing == null)
            return false;

        var totalHours = (soldDate - listing.FirstSeenAt).TotalHours;
        return totalHours < 24;
    }
}
