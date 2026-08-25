using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.GiroMetrics.Queries.GetGiroMetrics;
using GiroRapido.Domain.Entities;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class GetGiroMetricsQueryHandlerTests
{
    private readonly IGiroMetricRepository _repositoryMock;
    private readonly GetGiroMetricsQueryHandler _handler;

    public GetGiroMetricsQueryHandlerTests()
    {
        _repositoryMock = Substitute.For<IGiroMetricRepository>();
        _handler = new GetGiroMetricsQueryHandler(_repositoryMock);
    }

    [Fact]
    public async Task Handle_WithSpecificLocationFilter_ShouldReturnFilteredGiroMetrics()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var domainMetric = GiroMetric.Create(
            regionDDD: 11,
            vehicleModelId: vehicleModelId,
            timeToSellDays: 12.0,
            activeSupplyCount: 8,
            salesVolume30d: 15,
            giroScore: 90.0m,
            city: "São Paulo",
            neighborhood: "Alto do Ipiranga",
            state: "SP"
        );

        _repositoryMock.GetByLocationAndModelAsync(11, "São Paulo", "Alto do Ipiranga", vehicleModelId, Arg.Any<CancellationToken>())
            .Returns(new List<GiroMetric> { domainMetric });

        var query = new GetGiroMetricsQuery(
            RegionDDD: 11,
            VehicleModelId: vehicleModelId,
            City: "São Paulo",
            Neighborhood: "Alto do Ipiranga"
        );

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.Should().HaveCount(1);

        var dto = result[0];
        dto.City.Should().Be("São Paulo");
        dto.Neighborhood.Should().Be("Alto do Ipiranga");
        dto.RegionDDD.Should().Be(11);
        dto.GiroScore.Should().Be(90.0m);
        dto.TimeToSellDays.Should().Be(12.0);
    }

    [Fact]
    public async Task Handle_WithoutCity_ShouldQueryFallbackByDDD()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var domainMetric = GiroMetric.Create(
            regionDDD: 12,
            vehicleModelId: vehicleModelId,
            timeToSellDays: 18.0,
            activeSupplyCount: 20,
            salesVolume30d: 10,
            giroScore: 75.0m
        );

        _repositoryMock.GetByLocationAndModelAsync(12, null, null, vehicleModelId, Arg.Any<CancellationToken>())
            .Returns(new List<GiroMetric> { domainMetric });

        var query = new GetGiroMetricsQuery(RegionDDD: 12, VehicleModelId: vehicleModelId);

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.Should().HaveCount(1);
        result[0].City.Should().BeNull();
        result[0].RegionDDD.Should().Be(12);
        result[0].GiroScore.Should().Be(75.0m);
    }
}
