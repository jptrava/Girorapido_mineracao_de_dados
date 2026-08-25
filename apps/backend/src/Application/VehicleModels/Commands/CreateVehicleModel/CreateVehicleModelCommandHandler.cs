using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Mediator;

namespace GiroRapido.Application.VehicleModels.Commands.CreateVehicleModel;

public class CreateVehicleModelCommandHandler : ICommandHandler<CreateVehicleModelCommand, Guid>
{
    private readonly IVehicleModelRepository _vehicleModelRepository;

    public CreateVehicleModelCommandHandler(IVehicleModelRepository vehicleModelRepository)
    {
        _vehicleModelRepository = vehicleModelRepository;
    }

    public async ValueTask<Guid> Handle(CreateVehicleModelCommand command, CancellationToken cancellationToken)
    {
        var vehicleModel = VehicleModel.Create(
            brand: command.Brand,
            model: command.Model,
            version: command.Version,
            modelYear: command.ModelYear,
            fipeCode: command.FipeCode,
            category: command.Category
        );

        await _vehicleModelRepository.AddAsync(vehicleModel, cancellationToken);

        return vehicleModel.Id;
    }
}
