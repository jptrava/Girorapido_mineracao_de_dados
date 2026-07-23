using System;
using GiroRapido.Domain.Enums;

namespace GiroRapido.Domain.Entities;

public class DealerListing
{
    public Guid Id { get; private set; }
    public string SourcePortal { get; private set; } = string.Empty;
    public string ExternalId { get; private set; } = string.Empty;
    public string DealerName { get; private set; } = string.Empty;
    public decimal Price { get; private set; }
    public int Mileage { get; private set; }
    public int RegionDDD { get; private set; }
    public Guid VehicleModelId { get; private set; }
    public ListingStatus Status { get; private set; }
    public DateTime FirstSeenAt { get; private set; }
    public DateTime LastSeenAt { get; private set; }

    private DealerListing() { }

    public static DealerListing Create(
        string sourcePortal,
        string externalId,
        string dealerName,
        decimal price,
        int mileage,
        int regionDDD,
        Guid vehicleModelId)
    {
        if (price < 0)
            throw new ArgumentOutOfRangeException(nameof(price), "Preço não pode ser negativo.");

        if (mileage < 0)
            throw new ArgumentOutOfRangeException(nameof(mileage), "Quilometragem não pode ser negativa.");

        if (regionDDD < 11 || regionDDD > 99)
            throw new ArgumentOutOfRangeException(nameof(regionDDD), "DDD da região é inválido.");

        var now = DateTime.UtcNow;

        return new DealerListing
        {
            Id = Guid.NewGuid(),
            SourcePortal = sourcePortal?.Trim() ?? string.Empty,
            ExternalId = externalId?.Trim() ?? string.Empty,
            DealerName = dealerName?.Trim() ?? string.Empty,
            Price = price,
            Mileage = mileage,
            RegionDDD = regionDDD,
            VehicleModelId = vehicleModelId,
            Status = ListingStatus.Active,
            FirstSeenAt = now,
            LastSeenAt = now
        };
    }

    public void MarkAsSold(DateTime soldAt)
    {
        Status = ListingStatus.Sold;
        LastSeenAt = soldAt;
    }

    public void Touch(DateTime seenAt)
    {
        LastSeenAt = seenAt;
    }
}
