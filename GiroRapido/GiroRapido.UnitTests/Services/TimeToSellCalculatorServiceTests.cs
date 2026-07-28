using System;
using FluentAssertions;
using GiroRapido.Application.Common.Services;
using GiroRapido.Domain.Entities;
using Xunit;

namespace GiroRapido.UnitTests.Services;

public class TimeToSellCalculatorServiceTests
{
    private readonly TimeToSellCalculatorService _service;

    public TimeToSellCalculatorServiceTests()
    {
        _service = new TimeToSellCalculatorService();
    }

    [Fact]
    public void Calculate_WhenSoldAfter15Days_ShouldReturn15DaysAndValidForMetrics()
    {
        // Arrange
        var listing = DealerListing.Create("OLX", "123", "Dealer X", 80000m, 20000, 11, Guid.NewGuid());
        var evaluationDate = listing.FirstSeenAt.AddDays(15);

        // Act
        var result = _service.Calculate(listing, evaluationDate);

        // Assert
        result.DaysOnLot.Should().Be(15);
        result.IsValidForMetrics.Should().BeTrue();
        result.IsGhost.Should().BeFalse();
    }

    [Fact]
    public void Calculate_WhenSoldUnder24Hours_ShouldBeInvalidForMetrics()
    {
        // Arrange
        var listing = DealerListing.Create("OLX", "124", "Dealer Y", 50000m, 10000, 11, Guid.NewGuid());
        var evaluationDate = listing.FirstSeenAt.AddHours(12);

        // Act
        var result = _service.Calculate(listing, evaluationDate);

        // Assert
        result.DaysOnLot.Should().Be(0);
        result.IsValidForMetrics.Should().BeFalse("removals in less than 24 hours are likely posting errors");
    }

    [Fact]
    public void IsGhostListing_WhenActiveOver60Days_ShouldReturnTrue()
    {
        // Arrange
        var listing = DealerListing.Create("Webmotors", "555", "Dealer Z", 120000m, 5000, 11, Guid.NewGuid());
        var evaluationDate = listing.FirstSeenAt.AddDays(65);

        // Act
        var isGhost = _service.IsGhostListing(listing, evaluationDate, ghostThresholdDays: 60);

        // Assert
        isGhost.Should().BeTrue();
    }

    [Fact]
    public void IsGhostListing_WhenActiveUnder60Days_ShouldReturnFalse()
    {
        // Arrange
        var listing = DealerListing.Create("Webmotors", "556", "Dealer Z", 120000m, 5000, 11, Guid.NewGuid());
        var evaluationDate = listing.FirstSeenAt.AddDays(30);

        // Act
        var isGhost = _service.IsGhostListing(listing, evaluationDate, ghostThresholdDays: 60);

        // Assert
        isGhost.Should().BeFalse();
    }
}
