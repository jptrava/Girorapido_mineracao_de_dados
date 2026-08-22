using System;
using System.Net.Sockets;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Infrastructure.BackgroundServices;
using GiroRapido.Infrastructure.Persistence;
using GiroRapido.Infrastructure.Persistence.Repositories;
using GiroRapido.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Polly;
using StackExchange.Redis;

namespace GiroRapido.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("DefaultConnection");
        if (string.IsNullOrWhiteSpace(connectionString))
        {
            connectionString = "Host=localhost;Database=girorapido_db;Username=postgres;Password=postgres";
        }

        services.AddDbContext<GiroDbContext>(options =>
        {
            options.UseNpgsql(connectionString, npgsqlOptions =>
                npgsqlOptions.MigrationsAssembly(typeof(GiroDbContext).Assembly.FullName));
            options.ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.RelationalEventId.PendingModelChangesWarning));
        });

        services.AddScoped<IVehicleModelRepository, VehicleModelRepository>();
        services.AddScoped<IDealerListingRepository, DealerListingRepository>();
        services.AddScoped<IGiroMetricRepository, GiroMetricRepository>();

        // Redis Stream Configuration with Polly retry
        var redisConnectionString = configuration.GetConnectionString("Redis");
        if (string.IsNullOrWhiteSpace(redisConnectionString))
        {
            redisConnectionString = "localhost:6379";
        }
        services.AddSingleton<IConnectionMultiplexer>(serviceProvider =>
        {
            var logger = serviceProvider.GetService<ILogger<IConnectionMultiplexer>>();

            var retryPolicy = Policy
                .Handle<RedisConnectionException>()
                .Or<SocketException>()
                .WaitAndRetry(
                    retryCount: 5,
                    sleepDurationProvider: attempt => TimeSpan.FromSeconds(Math.Pow(2, attempt)),
                    onRetry: (exception, timeSpan, attempt, _) =>
                    {
                        logger?.LogWarning(
                            "[Redis] Tentativa {Attempt}/5 de conexão falhou: {Message}. Aguardando {Seconds}s...",
                            attempt, exception.Message, timeSpan.TotalSeconds);
                    });

            return retryPolicy.Execute(() => ConnectionMultiplexer.Connect(redisConnectionString));
        });

        services.AddSingleton<IRedisQueueService, RedisQueueService>();

        // Background Workers
        services.AddHostedService<ListingsIngestionWorker>();
        services.AddHostedService<GiroEngineWorker>();
        services.AddHostedService<ListingRemovalDetectionWorker>();

        return services;
    }
}
