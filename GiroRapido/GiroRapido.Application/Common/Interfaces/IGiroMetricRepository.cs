using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Domain.Entities;

namespace GiroRapido.Application.Common.Interfaces;

public interface IGiroMetricRepository
{
    Task<GiroMetric?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<GiroMetric>> GetByLocationAndModelAsync(int regionDDD, string? city = null, string? neighborhood = null, Guid? vehicleModelId = null, CancellationToken cancellationToken = default);
    Task AddAsync(GiroMetric giroMetric, CancellationToken cancellationToken = default);
    Task UpdateAsync(GiroMetric giroMetric, CancellationToken cancellationToken = default);
}
