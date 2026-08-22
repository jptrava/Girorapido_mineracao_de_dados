using System;

namespace GiroRapido.Domain.Entities;

public class GiroMetric
{
    public Guid Id { get; private set; }
    public string State { get; private set; } = "SP";
    public string? City { get; private set; }
    public string? Neighborhood { get; private set; }
    public int RegionDDD { get; private set; }
    public Guid VehicleModelId { get; private set; }
    public double TimeToSellDays { get; private set; }
    public int ActiveSupplyCount { get; private set; }
    public int SalesVolume30d { get; private set; }
    public decimal GiroScore { get; private set; }
    public DateTime CalculatedAt { get; private set; }

    private GiroMetric() { }

    public static GiroMetric Create(
        int regionDDD,
        Guid vehicleModelId,
        double timeToSellDays,
        int activeSupplyCount,
        int salesVolume30d,
        decimal giroScore,
        string? city = null,
        string? neighborhood = null,
        string state = "SP")
    {
        if (regionDDD < 11 || regionDDD > 99)
            throw new ArgumentOutOfRangeException(nameof(regionDDD), "DDD da região é inválido.");

        return new GiroMetric
        {
            Id = Guid.NewGuid(),
            State = string.IsNullOrWhiteSpace(state) ? "SP" : state.Trim().ToUpperInvariant(),
            City = string.IsNullOrWhiteSpace(city) ? null : city.Trim(),
            Neighborhood = string.IsNullOrWhiteSpace(neighborhood) ? null : neighborhood.Trim(),
            RegionDDD = regionDDD,
            VehicleModelId = vehicleModelId,
            TimeToSellDays = timeToSellDays,
            ActiveSupplyCount = activeSupplyCount,
            SalesVolume30d = salesVolume30d,
            GiroScore = giroScore,
            CalculatedAt = DateTime.UtcNow
        };
    }

    public void Update(
        double timeToSellDays,
        int activeSupplyCount,
        int salesVolume30d,
        decimal giroScore)
    {
        TimeToSellDays = timeToSellDays;
        ActiveSupplyCount = activeSupplyCount;
        SalesVolume30d = salesVolume30d;
        GiroScore = giroScore;
        CalculatedAt = DateTime.UtcNow;
    }
}
