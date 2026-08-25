using System;
using FluentAssertions;
using GiroRapido.Domain.Entities;
using Xunit;

namespace GiroRapido.UnitTests.Domain;

public class GiroMetricTests
{
    [Fact]
    public void Create_WithCityAndNeighborhood_ShouldInstantiateMetric()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var ddd = 11;
        var city = "São Paulo";
        var neighborhood = "Alto do Ipiranga";
        var timeToSellDays = 14.5;
        var activeSupply = 25;
        var salesVolume30d = 18;
        var score = 88.5m;

        // Act
        var metric = GiroMetric.Create(
            regionDDD: ddd,
            vehicleModelId: vehicleModelId,
            timeToSellDays: timeToSellDays,
            activeSupplyCount: activeSupply,
            salesVolume30d: salesVolume30d,
            giroScore: score,
            city: city,
            neighborhood: neighborhood,
            state: "SP"
        );

        // Assert
        metric.Should().NotBeNull();
        metric.Id.Should().NotBeEmpty();
        metric.RegionDDD.Should().Be(ddd);
        metric.City.Should().Be("São Paulo");
        metric.Neighborhood.Should().Be("Alto do Ipiranga");
        metric.State.Should().Be("SP");
        metric.VehicleModelId.Should().Be(vehicleModelId);
        metric.TimeToSellDays.Should().Be(timeToSellDays);
        metric.ActiveSupplyCount.Should().Be(activeSupply);
        metric.SalesVolume30d.Should().Be(salesVolume30d);
        metric.GiroScore.Should().Be(score);
    }

    [Fact]
    public void Create_WithoutCity_ShouldFallbackToDDD()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();

        // Act
        var metric = GiroMetric.Create(
            regionDDD: 12,
            vehicleModelId: vehicleModelId,
            timeToSellDays: 10.0,
            activeSupplyCount: 5,
            salesVolume30d: 8,
            giroScore: 92.0m
        );

        // Assert
        metric.City.Should().BeNull();
        metric.Neighborhood.Should().BeNull();
        metric.RegionDDD.Should().Be(12);
    }
}
