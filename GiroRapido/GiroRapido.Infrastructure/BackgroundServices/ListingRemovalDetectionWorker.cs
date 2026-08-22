using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.DealerListings.Commands.DetectRemovedListings;
using Mediator;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Infrastructure.BackgroundServices;

public class ListingRemovalDetectionWorker : BackgroundService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly IConfiguration _configuration;
    private readonly ILogger<ListingRemovalDetectionWorker> _logger;

    public ListingRemovalDetectionWorker(
        IServiceProvider serviceProvider,
        IConfiguration configuration,
        ILogger<ListingRemovalDetectionWorker> logger)
    {
        _serviceProvider = serviceProvider;
        _configuration = configuration;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("[ListingRemovalWorker] Worker de Detecção de Remoção/Venda iniciado.");

        // Aguarda 20 segundos após o startup
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(20), stoppingToken);
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            return;
        }

        var intervalHours = 6;
        if (int.TryParse(_configuration["ListingRemoval:CheckIntervalHours"], out var parsed) && parsed > 0)
        {
            intervalHours = parsed;
        }

        var thresholdHours = 48;
        if (int.TryParse(_configuration["ListingRemoval:InactiveThresholdHours"], out var parsedThreshold) && parsedThreshold > 0)
        {
            thresholdHours = parsedThreshold;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                using var scope = _serviceProvider.CreateScope();
                var mediator = scope.ServiceProvider.GetRequiredService<IMediator>();

                _logger.LogInformation("[ListingRemovalWorker] Disparando rotina de detecção de anúncios finalizados...");
                var result = await mediator.Send(new DetectRemovedListingsCommand(thresholdHours), stoppingToken);

                _logger.LogInformation(
                    "[ListingRemovalWorker] Rotina finalizada com sucesso. Inativos avaliados: {Total}, Marcados como vendidos: {Sold}, Fantasmas: {Ghosts}",
                    result.CheckedCount,
                    result.MarkedAsSoldCount,
                    result.GhostCount);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[ListingRemovalWorker] Erro durante a rotina de detecção de remoção de anúncios.");
            }

            try
            {
                await Task.Delay(TimeSpan.FromHours(intervalHours), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }

        _logger.LogInformation("[ListingRemovalWorker] Worker de Detecção de Remoção/Venda finalizado.");
    }
}
