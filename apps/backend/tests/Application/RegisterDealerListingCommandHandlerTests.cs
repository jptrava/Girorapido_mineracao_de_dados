using System;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.DealerListings.Commands.RegisterDealerListing;
using GiroRapido.Domain.Entities;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class RegisterDealerListingCommandHandlerTests
{
    private readonly IDealerListingRepository _repositoryMock;
    private readonly RegisterDealerListingCommandHandler _handler;

    public RegisterDealerListingCommandHandlerTests()
    {
        _repositoryMock = Substitute.For<IDealerListingRepository>();
        _handler = new RegisterDealerListingCommandHandler(_repositoryMock);
    }

    [Fact]
    public async Task Handle_WithValidListing_ShouldAddListingToRepository()
    {
        // Arrange
        var vehicleModelId = Guid.NewGuid();
        var command = new RegisterDealerListingCommand(
            SourcePortal: "OLX",
            ExternalId: "OLX-998877",
            DealerName: "Ipiranga Motors",
            Price: 52000m,
            Mileage: 35000,
            RegionDDD: 11,
            VehicleModelId: vehicleModelId,
            City: "São Paulo",
            Neighborhood: "Alto do Ipiranga",
            State: "SP",
            ZipCode: "04200-000"
        );

        // Act
        var listingId = await _handler.Handle(command, CancellationToken.None);

        // Assert
        listingId.Should().NotBeEmpty();
        await _repositoryMock.Received(1).AddAsync(Arg.Is<DealerListing>(l =>
            l.SourcePortal == "OLX" &&
            l.ExternalId == "OLX-998877" &&
            l.Price == 52000m &&
            l.City == "São Paulo" &&
            l.Neighborhood == "Alto do Ipiranga" &&
            l.RegionDDD == 11
        ), Arg.Any<CancellationToken>());
    }

    [Fact]
    public void Validator_WithNegativePriceOrInvalidDDD_ShouldFailValidation()
    {
        // Arrange
        var validator = new RegisterDealerListingCommandValidator();
        var command = new RegisterDealerListingCommand("OLX", "123", "Dealer", -100m, 1000, 5, Guid.NewGuid());

        // Act
        var result = validator.Validate(command);

        // Assert
        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(RegisterDealerListingCommand.Price));
        result.Errors.Should().Contain(e => e.PropertyName == nameof(RegisterDealerListingCommand.RegionDDD));
    }
}
