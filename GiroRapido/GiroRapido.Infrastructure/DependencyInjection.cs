using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Infrastructure.BackgroundServices;
using GiroRapido.Infrastructure.Persistence;
using GiroRapido.Infrastructure.Persistence.Repositories;
using GiroRapido.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StackExchange.Redis;

namespace GiroRapido.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection") 
            ?? "Host=localhost;Database=girorapido_db;Username=postgres;Password=postgres";

        services.AddDbContext<GiroDbContext>(options =>
        {
            options.UseNpgsql(connectionString, npgsqlOptions =>
                npgsqlOptions.MigrationsAssembly(typeof(GiroDbContext).Assembly.FullName));
            options.ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
        });

        services.AddScoped<IVehicleModelRepository, VehicleModelRepository>();
        services.AddScoped<IDealerListingRepository, DealerListingRepository>();
        services.AddScoped<IGiroMetricRepository, GiroMetricRepository>();

        // Redis Stream Configuration
        var redisConnectionString = configuration.GetConnectionString("Redis") ?? "localhost:6379";
        services.AddSingleton<IConnectionMultiplexer>(_ => ConnectionMultiplexer.Connect(redisConnectionString));
        services.AddSingleton<IRedisQueueService, RedisQueueService>();

        // Background Worker
        services.AddHostedService<ListingsIngestionWorker>();

        return services;
    }
}
