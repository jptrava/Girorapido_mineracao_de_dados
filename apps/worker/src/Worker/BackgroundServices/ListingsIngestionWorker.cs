using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.Ingestion.Commands.IngestListings;
using Mediator;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Worker.BackgroundServices;

public class ListingsIngestionWorker : BackgroundService
{
    private readonly IRedisQueueService _redisQueue;
    private readonly IServiceProvider _serviceProvider;
    private readonly ILogger<ListingsIngestionWorker> _logger;
    private readonly Dictionary<string, int> _failureCount = new();
    private const int MaxRetriesPerMessage = 3;

    public ListingsIngestionWorker(
        IRedisQueueService redisQueue,
        IServiceProvider serviceProvider,
        ILogger<ListingsIngestionWorker> logger)
    {
        _redisQueue = redisQueue;
        _serviceProvider = serviceProvider;
        _logger = logger;
    }

    public async Task<bool> ProcessNextBatchAsync(CancellationToken cancellationToken)
    {
        var batch = await _redisQueue.DequeueListingBatchAsync(cancellationToken: cancellationToken);
        if (batch == null || batch.Listings.Count == 0)
        {
            return false;
        }

        try
        {
            using var scope = _serviceProvider.CreateScope();
            var mediator = scope.ServiceProvider.GetRequiredService<IMediator>();

            var command = new IngestListingsCommand(batch.Listings, DirectProcessing: true);
            var result = await mediator.Send(command, cancellationToken);

            await _redisQueue.AcknowledgeMessageAsync(batch.MessageId, cancellationToken: cancellationToken);
            _failureCount.Remove(batch.MessageId);

            _logger.LogInformation(
                "[ListingsIngestionWorker] Batch {MessageId} com {Total} anúncios processado com sucesso. (Sucesso: {ProcessedCount}, Falhas: {FailedCount})",
                batch.MessageId,
                batch.Listings.Count,
                result.ProcessedCount,
                result.FailedCount);

            if (result.FailedCount > 0)
            {
                _logger.LogWarning(
                    "[ListingsIngestionWorker] Batch {MessageId} teve {FailedCount} falhas parciais de persistência.",
                    batch.MessageId,
                    result.FailedCount);
            }

            return true;
        }
        catch (Exception ex)
        {
            _failureCount.TryGetValue(batch.MessageId, out var count);
            count++;
            _failureCount[batch.MessageId] = count;

            if (count >= MaxRetriesPerMessage)
            {
                _logger.LogError(ex,
                    "[ListingsIngestionWorker] Batch {MessageId} excedeu {Max} tentativas. Descartando (XACK sem reprocessar).",
                    batch.MessageId,
                    MaxRetriesPerMessage);
                await _redisQueue.AcknowledgeMessageAsync(batch.MessageId, cancellationToken: cancellationToken);
                _failureCount.Remove(batch.MessageId);
            }
            else
            {
                _logger.LogWarning(ex,
                    "[ListingsIngestionWorker] Erro ao processar batch {MessageId} do Redis Stream. Tentativa {Count}/{Max}.",
                    batch.MessageId,
                    count,
                    MaxRetriesPerMessage);
            }

            return false;
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("[ListingsIngestionWorker] Worker Service iniciado. Monitorando a fila Redis Stream...");

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                var processed = await ProcessNextBatchAsync(stoppingToken);
                if (!processed)
                {
                    await Task.Delay(1000, stoppingToken);
                }
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[ListingsIngestionWorker] Erro não tratado na alça de execução do worker.");
                await Task.Delay(2000, stoppingToken);
            }
        }

        _logger.LogInformation("[ListingsIngestionWorker] Worker Service finalizado.");
    }
}
