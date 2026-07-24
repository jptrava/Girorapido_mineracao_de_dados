using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Infrastructure.Persistence;
using GiroRapido.Infrastructure.Persistence.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace GiroRapido.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection") 
            ?? "Host=localhost;Database=girorapido_db;Username=postgres;Password=postgres";

        services.AddDbContext<GiroDbContext>(options =>
            options.UseNpgsql(connectionString, npgsqlOptions =>
                npgsqlOptions.MigrationsAssembly(typeof(GiroDbContext).Assembly.FullName)));

        services.AddScoped<IVehicleModelRepository, VehicleModelRepository>();
        services.AddScoped<IDealerListingRepository, DealerListingRepository>();
        services.AddScoped<IGiroMetricRepository, GiroMetricRepository>();

        return services;
    }
}
