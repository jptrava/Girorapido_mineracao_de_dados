using System;
using FluentAssertions;
using GiroRapido.Domain.Entities;
using Xunit;

namespace GiroRapido.UnitTests.Domain;

public class VehicleModelTests
{
    [Fact]
    public void Create_WithValidParameters_ShouldInstantiateVehicleModel()
    {
        // Arrange
        var brand = "Volkswagen";
        var model = "Gol";
        var version = "1.0 MPI 8V Flex 4P Manual";
        var year = 2021;
        var fipeCode = "005380-5";

        // Act
        var vehicle = VehicleModel.Create(brand, model, version, year, fipeCode);

        // Assert
        vehicle.Should().NotBeNull();
        vehicle.Id.Should().NotBeEmpty();
        vehicle.Brand.Should().Be(brand);
        vehicle.Model.Should().Be(model);
        vehicle.Version.Should().Be(version);
        vehicle.ModelYear.Should().Be(year);
        vehicle.FipeCode.Should().Be(fipeCode);
    }

    [Theory]
    [InlineData("", "Gol")]
    [InlineData("Volkswagen", "")]
    [InlineData(null, "Gol")]
    [InlineData("Volkswagen", null)]
    public void Create_WithMissingBrandOrModel_ShouldThrowArgumentException(string? brand, string? model)
    {
        // Act
        Action act = () => VehicleModel.Create(brand, model, "1.0", 2020, "000000-0");

        // Assert
        act.Should().Throw<ArgumentException>();
    }

    [Theory]
    [InlineData(1899)]
    [InlineData(2101)]
    public void Create_WithInvalidYear_ShouldThrowArgumentOutOfRangeException(int year)
    {
        // Act
        Action act = () => VehicleModel.Create("Volkswagen", "Gol", "1.0", year, "000000-0");

        // Assert
        act.Should().Throw<ArgumentOutOfRangeException>();
    }
}
