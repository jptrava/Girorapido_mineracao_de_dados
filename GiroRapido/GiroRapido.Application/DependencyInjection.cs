using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.Common.Services;
using Mediator;
using Microsoft.Extensions.DependencyInjection;

[assembly: MediatorOptions(ServiceLifetime = ServiceLifetime.Scoped)]

namespace GiroRapido.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddMediator();
        services.AddSingleton<IVehicleNormalizerService, VehicleNormalizerService>();
        services.AddSingleton<ITimeToSellCalculatorService, TimeToSellCalculatorService>();
        services.AddSingleton<IFleetProvider, MockFleetProvider>();
        return services;
    }
}
