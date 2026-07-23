using System;
using FluentAssertions;
using GiroRapido.Domain.Entities;
using GiroRapido.Domain.Enums;
using Xunit;

namespace GiroRapido.UnitTests.Domain;

public class DealerListingTests
{
    [Fact]
    public void Create_WithValidData_ShouldCreateActiveListing()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();

        // Act
        var listing = DealerListing.Create(
            sourcePortal: "OLX",
            externalId: "OLX-123456",
            dealerName: "Auto Shopping SP",
            price: 45000m,
            mileage: 50000,
            regionDDD: 11,
            vehicleModelId: vehicleModelId
        );

        // Assert
        listing.Should().NotBeNull();
        listing.Id.Should().NotBeEmpty();
        listing.SourcePortal.Should().Be("OLX");
        listing.ExternalId.Should().Be("OLX-123456");
        listing.DealerName.Should().Be("Auto Shopping SP");
        listing.Price.Should().Be(45000m);
        listing.Mileage.Should().Be(50000);
        listing.RegionDDD.Should().Be(11);
        listing.VehicleModelId.Should().Be(vehicleModelId);
        listing.Status.Should().Be(ListingStatus.Active);
        listing.FirstSeenAt.Should().BeCloseTo(DateTime.UtcNow, TimeSpan.FromSeconds(5));
    }

    [Fact]
    public void MarkAsSold_ShouldUpdateStatusAndLastSeenAt()
    {
        // Arrange
        var listing = DealerListing.Create("OLX", "OLX-123", "Dealer", 50000m, 10000, 11, Guid.NewGuid());
        var soldDate = DateTime.UtcNow;

        // Act
        listing.MarkAsSold(soldDate);

        // Assert
        listing.Status.Should().Be(ListingStatus.Sold);
        listing.LastSeenAt.Should().Be(soldDate);
    }

    [Theory]
    [InlineData(-100)]
    [InlineData(-1)]
    public void Create_WithNegativePrice_ShouldThrowArgumentOutOfRangeException(decimal price)
    {
        Action act = () => DealerListing.Create("OLX", "123", "Dealer", price, 10000, 11, Guid.NewGuid());
        act.Should().Throw<ArgumentOutOfRangeException>();
    }

    [Theory]
    [InlineData(5)]
    [InlineData(100)]
    public void Create_WithInvalidDDD_ShouldThrowArgumentOutOfRangeException(int ddd)
    {
        Action act = () => DealerListing.Create("OLX", "123", "Dealer", 50000m, 10000, ddd, Guid.NewGuid());
        act.Should().Throw<ArgumentOutOfRangeException>();
    }
}
