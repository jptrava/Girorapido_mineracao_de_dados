using System;
using Mediator;

namespace GiroRapido.Application.VehicleModels.Commands.CreateVehicleModel;

public record CreateVehicleModelCommand(
    string Brand,
    string Model,
    string Version,
    int ModelYear,
    string FipeCode,
    string? Category = null
) : ICommand<Guid>;
