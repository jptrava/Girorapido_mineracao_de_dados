using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.GiroMetrics.Queries.CalculateGiroScore;
using GiroRapido.Domain.Entities;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class CalculateGiroScoreQueryHandlerTests
{
    private readonly IDealerListingRepository _listingRepositoryMock;
    private readonly IFleetProvider _fleetProviderMock;
    private readonly ITimeToSellCalculatorService _timeToSellCalculatorMock;
    private readonly CalculateGiroScoreQueryHandler _handler;

    public CalculateGiroScoreQueryHandlerTests()
    {
        _listingRepositoryMock = Substitute.For<IDealerListingRepository>();
        _fleetProviderMock = Substitute.For<IFleetProvider>();
        _timeToSellCalculatorMock = Substitute.For<ITimeToSellCalculatorService>();

        _handler = new CalculateGiroScoreQueryHandler(
            _listingRepositoryMock,
            _fleetProviderMock,
            _timeToSellCalculatorMock);
    }

    [Fact]
    public async Task Handle_WithHighDemandAndLowDaysOnLot_ShouldReturnHighScoreAndHotBuyTag()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var query = new CalculateGiroScoreQuery(11, vehicleModelId);

        var activeListing1 = DealerListing.Create("OLX", "1", "Dealer A", 80000m, 10000, 11, vehicleModelId);
        var activeListing2 = DealerListing.Create("Webmotors", "2", "Dealer B", 82000m, 12000, 11, vehicleModelId);

        _listingRepositoryMock.GetActiveByRegionAndModelAsync(11, vehicleModelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(new[] { activeListing1, activeListing2 }));

        var soldListing1 = DealerListing.Create("OLX", "3", "Dealer A", 79000m, 15000, 11, vehicleModelId);
        soldListing1.MarkAsSold(soldListing1.FirstSeenAt.AddDays(10));
        var soldListing2 = DealerListing.Create("OLX", "4", "Dealer C", 81000m, 8000, 11, vehicleModelId);
        soldListing2.MarkAsSold(soldListing2.FirstSeenAt.AddDays(12));

        _listingRepositoryMock.GetSoldByRegionAndModelAsync(11, vehicleModelId, Arg.Any<int>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(new[] { soldListing1, soldListing2 }));

        _fleetProviderMock.GetFleetCountAsync(11, vehicleModelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(5000));

        _timeToSellCalculatorMock.Calculate(Arg.Any<DealerListing>(), Arg.Any<DateTime>())
            .Returns(call =>
            {
                var l = call.Arg<DealerListing>();
                return new TimeToSellResult((int)(l.LastSeenAt - l.FirstSeenAt).TotalDays, true, false);
            });

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.RegionDDD.Should().Be(11);
        result.VehicleModelId.Should().Be(vehicleModelId);
        result.ActiveSupplyCount.Should().Be(2);
        result.SalesVolume30d.Should().Be(2);
        result.FleetCount.Should().Be(5000);
        result.GiroScore.Should().BeGreaterThan(75.0m);
        result.RecommendationTag.Should().Be("HOT_BUY");
    }

    [Fact]
    public async Task Handle_WithHighDaysOnLotAndLowSales_ShouldReturnLowScoreAndSlowGiroTag()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var query = new CalculateGiroScoreQuery(11, vehicleModelId);

        _listingRepositoryMock.GetActiveByRegionAndModelAsync(11, vehicleModelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(Array.Empty<DealerListing>()));

        var soldListing = DealerListing.Create("OLX", "30", "Dealer Z", 150000m, 90000, 11, vehicleModelId);
        soldListing.MarkAsSold(soldListing.FirstSeenAt.AddDays(65));

        _listingRepositoryMock.GetSoldByRegionAndModelAsync(11, vehicleModelId, Arg.Any<int>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(new[] { soldListing }));

        _fleetProviderMock.GetFleetCountAsync(11, vehicleModelId, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult(100));

        _timeToSellCalculatorMock.Calculate(Arg.Any<DealerListing>(), Arg.Any<DateTime>())
            .Returns(new TimeToSellResult(65, false, true)); // Ghost / slow

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.GiroScore.Should().BeLessThan(40.0m);
        result.RecommendationTag.Should().Be("SLOW_GIRO");
    }
}
