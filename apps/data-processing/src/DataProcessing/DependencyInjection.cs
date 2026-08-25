using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.Common.Services;
using Microsoft.Extensions.DependencyInjection;

namespace GiroRapido.DataProcessing;

public static class DependencyInjection
{
    public static IServiceCollection AddDataProcessing(this IServiceCollection services)
    {
        services.AddSingleton<IVehicleNormalizerService, VehicleNormalizerService>();
        services.AddSingleton<ITimeToSellCalculatorService, TimeToSellCalculatorService>();
        services.AddSingleton<IFleetProvider, StubFleetProvider>();
        return services;
    }
}
