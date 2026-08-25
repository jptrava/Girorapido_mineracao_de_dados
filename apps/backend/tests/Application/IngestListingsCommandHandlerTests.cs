using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.Ingestion.Commands.IngestListings;
using GiroRapido.Domain.Entities;
using GiroRapido.Domain.Enums;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class IngestListingsCommandHandlerTests
{
    private readonly IVehicleModelRepository _vehicleRepositoryMock;
    private readonly IDealerListingRepository _listingRepositoryMock;
    private readonly IngestListingsCommandHandler _handler;

    public IngestListingsCommandHandlerTests()
    {
        _vehicleRepositoryMock = Substitute.For<IVehicleModelRepository>();
        _listingRepositoryMock = Substitute.For<IDealerListingRepository>();
        _handler = new IngestListingsCommandHandler(_vehicleRepositoryMock, _listingRepositoryMock);
    }

    [Fact]
    public async Task Handle_WithNewListing_ShouldCreateVehicleModelAndListing()
    {
        // Arrange
        _vehicleRepositoryMock.GetByFipeCodeAsync("005380-5", Arg.Any<CancellationToken>())
            .Returns((VehicleModel?)null);

        _listingRepositoryMock.GetByExternalIdAsync("OLX", "OLX-100", Arg.Any<CancellationToken>())
            .Returns((DealerListing?)null);

        var item = new IngestListingItemDto(
            SourcePortal: "OLX",
            ExternalId: "OLX-100",
            DealerName: "Auto SP",
            Price: 42000m,
            Mileage: 40000,
            Brand: "Volkswagen",
            Model: "Gol",
            Version: "1.0",
            ModelYear: 2021,
            FipeCode: "005380-5",
            RegionDDD: 11,
            City: "São Paulo",
            Neighborhood: "Alto do Ipiranga",
            State: "SP"
        );

        var command = new IngestListingsCommand(new List<IngestListingItemDto> { item });

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.ReceivedCount.Should().Be(1);
        result.ProcessedCount.Should().Be(1);
        result.FailedCount.Should().Be(0);

        await _vehicleRepositoryMock.Received(1).AddAsync(Arg.Is<VehicleModel>(v =>
            v.Brand == "Volkswagen" && v.Model == "Gol"
        ), Arg.Any<CancellationToken>());

        await _listingRepositoryMock.Received(1).AddAsync(Arg.Is<DealerListing>(l =>
            l.SourcePortal == "OLX" && l.ExternalId == "OLX-100" && l.City == "São Paulo"
        ), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Handle_WithExistingListing_ShouldTouchAndCallUpdateAsync()
    {
        // Arrange
        var existingVehicle = VehicleModel.Create("Volkswagen", "Gol", "1.0", 2021, "005380-5");
        var existingListing = DealerListing.Create("OLX", "OLX-100", "Auto SP", 42000m, 40000, 11, existingVehicle.Id, "São Paulo");

        _vehicleRepositoryMock.GetByFipeCodeAsync("005380-5", Arg.Any<CancellationToken>())
            .Returns(existingVehicle);

        _listingRepositoryMock.GetByExternalIdAsync("OLX", "OLX-100", Arg.Any<CancellationToken>())
            .Returns(existingListing);

        var item = new IngestListingItemDto(
            SourcePortal: "OLX",
            ExternalId: "OLX-100",
            DealerName: "Auto SP",
            Price: 42000m,
            Mileage: 40000,
            Brand: "Volkswagen",
            Model: "Gol",
            Version: "1.0",
            ModelYear: 2021,
            FipeCode: "005380-5",
            RegionDDD: 11,
            City: "São Paulo"
        );

        var command = new IngestListingsCommand(new List<IngestListingItemDto> { item });

        // Act
        var result = await _handler.Handle(command, CancellationToken.None);

        // Assert
        result.ProcessedCount.Should().Be(1);
        await _listingRepositoryMock.Received(1).UpdateAsync(existingListing, Arg.Any<CancellationToken>());
    }

    [Fact]
    public void Validator_WithEmptyBatch_ShouldFailValidation()
    {
        // Arrange
        var validator = new IngestListingsCommandValidator();
        var command = new IngestListingsCommand(new List<IngestListingItemDto>());

        // Act
        var result = validator.Validate(command);

        // Assert
        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(IngestListingsCommand.Listings));
    }
}
