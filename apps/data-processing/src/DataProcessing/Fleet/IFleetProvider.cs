using System;
using System.Threading;
using System.Threading.Tasks;

namespace GiroRapido.Application.Common.Interfaces;

public interface IFleetProvider
{
    Task<int> GetFleetCountAsync(int regionDDD, Guid vehicleModelId, CancellationToken cancellationToken = default);
}
