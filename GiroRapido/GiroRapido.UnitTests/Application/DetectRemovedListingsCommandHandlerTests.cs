using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.DealerListings.Commands.DetectRemovedListings;
using GiroRapido.Domain.Entities;
using GiroRapido.Domain.Enums;
using Microsoft.Extensions.Logging;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class DetectRemovedListingsCommandHandlerTests
{
    private readonly IDealerListingRepository _listingRepositoryMock;
    private readonly ILogger<DetectRemovedListingsCommandHandler> _loggerMock;
    private readonly DetectRemovedListingsCommandHandler _handler;

    public DetectRemovedListingsCommandHandlerTests()
    {
        _listingRepositoryMock = Substitute.For<IDealerListingRepository>();
        _loggerMock = Substitute.For<ILogger<DetectRemovedListingsCommandHandler>>();

        _handler = new DetectRemovedListingsCommandHandler(
            _listingRepositoryMock,
            _loggerMock);
    }

    [Fact]
    public async Task Handle_WithNoInactiveListings_ShouldReturnZeroCounts()
    {
        // Arrange
        _listingRepositoryMock.GetInactiveActiveListingsAsync(Arg.Any<DateTime>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(Array.Empty<DealerListing>()));

        var command = new DetectRemovedListingsCommand(48);

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.CheckedCount.Should().Be(0);
        result.MarkedAsSoldCount.Should().Be(0);
        result.GhostCount.Should().Be(0);
    }

    [Fact]
    public async Task Handle_WithListingInactiveFor3Days_ShouldMarkAsSold()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var listing = DealerListing.Create("webmotors", "WM-123", "Dealer X", 60000m, 25000, 11, vehicleModelId);
        
        // Simular que foi visto pela última vez há 3 dias atrás
        listing.Touch(DateTime.UtcNow.AddDays(-3));

        _listingRepositoryMock.GetInactiveActiveListingsAsync(Arg.Any<DateTime>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(new[] { listing }));

        var command = new DetectRemovedListingsCommand(48);

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.CheckedCount.Should().Be(1);
        result.MarkedAsSoldCount.Should().Be(1);
        result.GhostCount.Should().Be(0);

        listing.Status.Should().Be(ListingStatus.Sold);
        await _listingRepositoryMock.Received(1).UpdateAsync(listing, Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithListingInactiveFor70Days_ShouldBeCountedAsGhostAndNotMarkedAsSold()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var listing = DealerListing.Create("olx", "OLX-999", "Dealer Y", 45000m, 70000, 11, vehicleModelId);
        
        // Simular que foi visto pela última vez há 70 dias atrás
        listing.Touch(DateTime.UtcNow.AddDays(-70));

        _listingRepositoryMock.GetInactiveActiveListingsAsync(Arg.Any<DateTime>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<DealerListing>>(new[] { listing }));

        var command = new DetectRemovedListingsCommand(48);

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.CheckedCount.Should().Be(1);
        result.MarkedAsSoldCount.Should().Be(0);
        result.GhostCount.Should().Be(1);

        listing.Status.Should().Be(ListingStatus.Active);
        await _listingRepositoryMock.DidNotReceive().UpdateAsync(listing, Arg.Any<CancellationToken>());
    }
}
