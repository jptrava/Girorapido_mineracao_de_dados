using System;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.VehicleModels.Commands.CreateVehicleModel;
using GiroRapido.Domain.Entities;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Application;

public class CreateVehicleModelCommandHandlerTests
{
    private readonly IVehicleModelRepository _repositoryMock;
    private readonly CreateVehicleModelCommandHandler _handler;

    public CreateVehicleModelCommandHandlerTests()
    {
        _repositoryMock = Substitute.For<IVehicleModelRepository>();
        _handler = new CreateVehicleModelCommandHandler(_repositoryMock);
    }

    [Fact]
    public async Task Handle_WithValidCommand_ShouldAddVehicleModelAndReturnId()
    {
        // Arrange
        var command = new CreateVehicleModelCommand(
            Brand: "Volkswagen",
            Model: "Polo",
            Version: "1.0 TSI Highline Automatico",
            ModelYear: 2022,
            FipeCode: "005481-0",
            Category: "Hatch"
        );

        // Act
        var resultId = await _handler.Handle(command, CancellationToken.None);

        // Assert
        resultId.Should().NotBeEmpty();
        await _repositoryMock.Received(1).AddAsync(Arg.Is<VehicleModel>(v =>
            v.Brand == "Volkswagen" &&
            v.Model == "Polo" &&
            v.ModelYear == 2022 &&
            v.FipeCode == "005481-0"
        ), Arg.Any<CancellationToken>());
    }

    [Fact]
    public void Validator_WithMissingBrandOrModel_ShouldFailValidation()
    {
        // Arrange
        var validator = new CreateVehicleModelCommandValidator();
        var command = new CreateVehicleModelCommand("", "", "1.0", 2020, "000000-0");

        // Act
        var result = validator.Validate(command);

        // Assert
        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateVehicleModelCommand.Brand));
        result.Errors.Should().Contain(e => e.PropertyName == nameof(CreateVehicleModelCommand.Model));
    }
}
