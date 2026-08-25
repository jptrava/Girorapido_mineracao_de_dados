using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.GiroMetrics.Queries.GetBuyListRecommendations;
using GiroRapido.Domain.Entities;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class GetBuyListRecommendationsQueryHandlerTests
{
    private readonly IGiroMetricRepository _metricRepositoryMock;
    private readonly IVehicleModelRepository _vehicleModelRepositoryMock;
    private readonly GetBuyListRecommendationsQueryHandler _handler;

    public GetBuyListRecommendationsQueryHandlerTests()
    {
        _metricRepositoryMock = Substitute.For<IGiroMetricRepository>();
        _vehicleModelRepositoryMock = Substitute.For<IVehicleModelRepository>();

        _handler = new GetBuyListRecommendationsQueryHandler(
            _metricRepositoryMock,
            _vehicleModelRepositoryMock);
    }

    [Fact]
    public async Task Handle_WithValidDDD_ShouldReturnTopRecommendationsOrderedByGiroScoreDescending()
    {
        // Arrange
        var modelId1 = Guid.NewGuid();
        var modelId2 = Guid.NewGuid();
        var query = new GetBuyListRecommendationsQuery(11, Limit: 20);

        var metric1 = GiroMetric.Create(11, modelId1, timeToSellDays: 12.0, activeSupplyCount: 5, salesVolume30d: 8, giroScore: 92.5m);
        var metric2 = GiroMetric.Create(11, modelId2, timeToSellDays: 20.0, activeSupplyCount: 10, salesVolume30d: 4, giroScore: 78.0m);

        _metricRepositoryMock.GetByLocationAndModelAsync(11, null, null, cancellationToken: Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<GiroMetric>>(new[] { metric1, metric2 }));

        var vehicleModel1 = VehicleModel.Create("Volkswagen", "Polo", "1.0 MPI", 2023, "001452-1");
        var vehicleModel2 = VehicleModel.Create("Chevrolet", "Onix", "1.0 LT", 2022, "002341-2");

        _vehicleModelRepositoryMock.GetByIdAsync(modelId1, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<VehicleModel?>(vehicleModel1));
        _vehicleModelRepositoryMock.GetByIdAsync(modelId2, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<VehicleModel?>(vehicleModel2));

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.Should().HaveCount(2);
        result[0].GiroScore.Should().Be(92.5m);
        result[0].Model.Should().Be("Polo");
        result[0].RecommendationTag.Should().Be("HOT_BUY");

        result[1].GiroScore.Should().Be(78.0m);
        result[1].Model.Should().Be("Onix");
    }

    [Fact]
    public async Task Handle_WithInvalidDDD_ShouldThrowArgumentOutOfRangeException()
    {
        // Arrange
        var query = new GetBuyListRecommendationsQuery(5);

        // Act
        Func<Task> act = async () => await _handler.Handle(query, CancellationToken.None);

        // Assert
        await act.Should().ThrowAsync<ArgumentOutOfRangeException>();
    }
}
