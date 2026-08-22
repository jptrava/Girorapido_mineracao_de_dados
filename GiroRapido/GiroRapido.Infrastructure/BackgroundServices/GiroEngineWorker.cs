using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.GiroMetrics.Commands.RecalculateGiroMetrics;
using Mediator;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Infrastructure.BackgroundServices;

public class GiroEngineWorker : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly IConfiguration _configuration;
    private readonly ILogger<GiroEngineWorker> _logger;

    public GiroEngineWorker(
        IServiceProvider serviceProvider,
        IConfiguration configuration,
        ILogger<GiroEngineWorker> logger)
    {
        _serviceProvider = serviceProvider;
        _configuration = configuration;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("[GiroEngineWorker] Motor de Inteligência de Giro iniciado.");

        // Aguarda 10 segundos após o startup para que a aplicação e o banco estejam estabilizados
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(10), stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return;
        }

        var intervalMinutes = 30;
        if (int.TryParse(_configuration["GiroEngine:RecalculationIntervalMinutes"], out var parsed) && parsed > 0)
        {
            intervalMinutes = parsed;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _serviceProvider.CreateScope();
                var mediator = scope.ServiceProvider.GetRequiredService<IMediator>();

                _logger.LogInformation("[GiroEngineWorker] Disparando ciclo de recálculo de métricas de giro...");
                var result = await mediator.Send(new RecalculateGiroMetricsCommand(), stoppingToken);

                _logger.LogInformation(
                    "[GiroEngineWorker] Ciclo concluído. Modelos: {Total}, Criados: {Created}, Atualizados: {Updated}, Duração: {DurationMs}ms",
                    result.ProcessedModelsCount,
                    result.CreatedMetricsCount,
                    result.UpdatedMetricsCount,
                    result.Duration.TotalMilliseconds);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[GiroEngineWorker] Erro inesperado ao executar ciclo do motor de giro.");
            }

            try
            {
                await Task.Delay(TimeSpan.FromMinutes(intervalMinutes), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }

        _logger.LogInformation("[GiroEngineWorker] Motor de Inteligência de Giro finalizado.");
    }
}
