using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Domain.Entities;

namespace GiroRapido.Application.Common.Interfaces;

public interface IVehicleModelRepository
{
    Task<VehicleModel?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<VehicleModel?> GetByFipeCodeAsync(string fipeCode, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<VehicleModel>> SearchAsync(string? brand, string? model, int? year, CancellationToken cancellationToken = default);
    Task AddAsync(VehicleModel vehicleModel, CancellationToken cancellationToken = default);
}
