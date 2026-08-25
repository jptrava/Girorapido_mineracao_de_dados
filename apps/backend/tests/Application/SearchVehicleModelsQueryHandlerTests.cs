using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.VehicleModels.Queries.SearchVehicleModels;
using GiroRapido.Domain.Entities;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class SearchVehicleModelsQueryHandlerTests
{
    private readonly IVehicleModelRepository _vehicleModelRepositoryMock;
    private readonly SearchVehicleModelsQueryHandler _handler;

    public SearchVehicleModelsQueryHandlerTests()
    {
        _vehicleModelRepositoryMock = Substitute.For<IVehicleModelRepository>();
        _handler = new SearchVehicleModelsQueryHandler(_vehicleModelRepositoryMock);
    }

    [Fact]
    public async Task Handle_WithMatchingBrandAndModel_ShouldReturnMatchingVehicleModels()
    {
        // Arrange
        var query = new SearchVehicleModelsQuery("Volkswagen", "Polo");

        var model1 = VehicleModel.Create("Volkswagen", "Polo", "1.0 MPI", 2023, "001452-1");
        var model2 = VehicleModel.Create("Volkswagen", "Polo", "1.0 TSI", 2022, "001452-2");

        _vehicleModelRepositoryMock.SearchAsync("Volkswagen", "Polo", null, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<VehicleModel>>(new[] { model1, model2 }));

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.Should().HaveCount(2);
        result[0].Brand.Should().Be("Volkswagen");
        result[0].Model.Should().Be("Polo");
        result[0].Version.Should().Be("1.0 MPI");
    }

    [Fact]
    public async Task Handle_WithNoMatches_ShouldReturnEmptyList()
    {
        // Arrange
        var query = new SearchVehicleModelsQuery("Ferrari", "Enzo");

        _vehicleModelRepositoryMock.SearchAsync("Ferrari", "Enzo", null, Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<IReadOnlyList<VehicleModel>>(Array.Empty<VehicleModel>()));

        // Act
        var result = await _handler.Handle(query, CancellationToken.None);

        // Assert
        result.Should().NotBeNull();
        result.Should().BeEmpty();
    }
}
