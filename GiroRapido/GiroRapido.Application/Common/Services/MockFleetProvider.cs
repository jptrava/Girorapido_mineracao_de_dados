using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;

namespace GiroRapido.Application.Common.Services;

public class MockFleetProvider : IFleetProvider
{
    public Task<int> GetFleetCountAsync(int regionDDD, Guid vehicleModelId, CancellationToken cancellationToken = default)
    {
        int baseCount = regionDDD switch
        {
            11 => 5000,
            19 => 3200,
            21 => 4500,
            31 => 2800,
            41 => 2100,
            51 => 1800,
            _  => 1200
        };

        return Task.FromResult(baseCount);
    }
}
