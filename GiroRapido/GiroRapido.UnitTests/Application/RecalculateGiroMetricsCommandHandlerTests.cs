using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.GiroMetrics.Commands.RecalculateGiroMetrics;
using GiroRapido.Domain.Entities;
using Microsoft.Extensions.Logging;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class RecalculateGiroMetricsCommandHandlerTests
{
    private readonly IDealerListingRepository _listingRepositoryMock;
    private readonly IGiroMetricRepository _giroMetricRepositoryMock;
    private readonly IFleetProvider _fleetProviderMock;
    private readonly ITimeToSellCalculatorService _timeToSellCalculatorMock;
    private readonly ILogger<RecalculateGiroMetricsCommandHandler> _loggerMock;
    private readonly RecalculateGiroMetricsCommandHandler _handler;

    public RecalculateGiroMetricsCommandHandlerTests()
    {
        _listingRepositoryMock = Substitute.For<IDealerListingRepository>();
        _giroMetricRepositoryMock = Substitute.For<IGiroMetricRepository>();
        _fleetProviderMock = Substitute.For<IFleetProvider>();
        _timeToSellCalculatorMock = Substitute.For<ITimeToSellCalculatorService>();
        _loggerMock = Substitute.For<ILogger<RecalculateGiroMetricsCommandHandler>>();

        _handler = new RecalculateGiroMetricsCommandHandler(
            _listingRepositoryMock,
            _giroMetricRepositoryMock,
            _fleetProviderMock,
            _timeToSellCalculatorMock,
            _loggerMock);
    }

    [Fact]
    public async Task Handle_WithNoDistinctPairs_ShouldReturnZeroCounts()
    {
        // Arrange
        _listingRepositoryMock.GetDistinctRegionModelsAsync(Arg.Any<int?>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<(int, Guid)>>(Array.Empty<(int, Guid)>()));

        var command = new RecalculateGiroMetricsCommand();

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.ProcessedModelsCount.Should().Be(0);
        result.CreatedMetricsCount.Should().Be(0);
        result.UpdatedMetricsCount.Should().Be(0);
    }

    [Fact]
    public async Task Handle_WithNewPair_ShouldCreateAndPersistMetric()
    {
        // Arrange
        var modelId = Guid.NewGuid();
        var regionDDD = 11;

        _listingRepositoryMock.GetDistinctRegionModelsAsync(Arg.Any<int?>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<(int, Guid)>>(new[] { (regionDDD, modelId) }));

        var activeListing = DealerListing.Create("OLX", "101", "Dealer A", 50000m, 20000, regionDDD, modelId);
        _listingRepositoryMock.GetActiveByRegionAndModelAsync(regionDDD, modelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(new[] { activeListing }));

        _listingRepositoryMock.GetSoldByRegionAndModelAsync(regionDDD, modelId, Arg.Any<int>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(Array.Empty<DealerListing>()));

        _fleetProviderMock.GetFleetCountAsync(regionDDD, modelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(2000));

        _giroMetricRepositoryMock.GetByLocationAndModelAsync(regionDDD, null, null, modelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<GiroMetric>>(Array.Empty<GiroMetric>()));

        var command = new RecalculateGiroMetricsCommand();

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.ProcessedModelsCount.Should().Be(1);
        result.CreatedMetricsCount.Should().Be(1);
        result.UpdatedMetricsCount.Should().Be(0);

        await _giroMetricRepositoryMock.Received(1).AddAsync(Arg.Any<GiroMetric>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithExistingMetric_ShouldUpdateExistingMetric()
    {
        // Arrange
        var modelId = Guid.NewGuid();
        var regionDDD = 11;

        _listingRepositoryMock.GetDistinctRegionModelsAsync(Arg.Any<int?>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<(int, Guid)>>(new[] { (regionDDD, modelId) }));

        _listingRepositoryMock.GetActiveByRegionAndModelAsync(regionDDD, modelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(Array.Empty<DealerListing>()));

        _listingRepositoryMock.GetSoldByRegionAndModelAsync(regionDDD, modelId, Arg.Any<int>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(Array.Empty<DealerListing>()));

        _fleetProviderMock.GetFleetCountAsync(regionDDD, modelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(1000));

        var existingMetric = GiroMetric.Create(regionDDD, modelId, 30.0, 1, 1, 60.0m);
        _giroMetricRepositoryMock.GetByLocationAndModelAsync(regionDDD, null, null, modelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<GiroMetric>>(new[] { existingMetric }));

        var command = new RecalculateGiroMetricsCommand(regionDDD);

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.ProcessedModelsCount.Should().Be(1);
        result.CreatedMetricsCount.Should().Be(0);
        result.UpdatedMetricsCount.Should().Be(1);

        await _giroMetricRepositoryMock.Received(1).UpdateAsync(existingMetric, Arg.Any<CancellationToken>());
    }
}
