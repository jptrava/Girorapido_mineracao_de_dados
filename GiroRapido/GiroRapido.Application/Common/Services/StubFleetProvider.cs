using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Application.Common.Services;

public class StubFleetProvider : IFleetProvider
{
    private readonly ILogger<StubFleetProvider>? _logger;
    private static bool _loggedWarningOnce;

    public StubFleetProvider(ILogger<StubFleetProvider>? logger = null)
    {
        _logger = logger;
    }

    public Task<int> GetFleetCountAsync(int regionDDD, Guid vehicleModelId, CancellationToken cancellationToken = default)
    {
        if (!_loggedWarningOnce)
        {
            _logger?.LogInformation("[FleetProvider] Utilizando estimativa de frota STUB (MVP) para DDD {RegionDDD}.", regionDDD);
            _loggedWarningOnce = true;
        }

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
