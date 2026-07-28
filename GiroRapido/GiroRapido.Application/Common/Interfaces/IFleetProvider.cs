using System;
using System.Threading;
using System.Threading.Tasks;

namespace GiroRapido.Application.Common.Interfaces;

public interface IFleetProvider
{
    /// <summary>
    /// Retorna a estimativa ou contagem oficial de veículos em circulação por DDD e ID do modelo.
    /// </summary>
    Task<int> GetFleetCountAsync(int regionDDD, Guid vehicleModelId, CancellationToken cancellationToken = default);
}
