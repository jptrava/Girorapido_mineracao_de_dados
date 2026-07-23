using System;
using FluentAssertions;
using GiroRapido.Domain.Entities;
using Xunit;

namespace GiroRapido.UnitTests.Domain;

public class GiroMetricTests
{
    [Fact]
    public void Create_WithValidParameters_ShouldCalculateGiroMetric()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var ddd = 12;
        var timeToSellDays = 14.5;
        var activeSupply = 25;
        var salesVolume30d = 18;
        var score = 88.5m;

        // Act
        var metric = GiroMetric.Create(ddd, vehicleModelId, timeToSellDays, activeSupply, salesVolume30d, score);

        // Assert
        metric.Should().NotBeNull();
        metric.Id.Should().NotBeEmpty();
        metric.RegionDDD.Should().Be(ddd);
        metric.VehicleModelId.Should().Be(vehicleModelId);
        metric.TimeToSellDays.Should().Be(timeToSellDays);
        metric.ActiveSupplyCount.Should().Be(activeSupply);
        metric.SalesVolume30d.Should().Be(salesVolume30d);
        metric.GiroScore.Should().Be(score);
    }
}
