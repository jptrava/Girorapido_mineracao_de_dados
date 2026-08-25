using System;
using System.Diagnostics;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Mediator;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Application.GiroMetrics.Commands.RecalculateGiroMetrics;

public class RecalculateGiroMetricsCommandHandler : ICommandHandler<RecalculateGiroMetricsCommand, RecalculateGiroMetricsResultDto>
{
    private readonly IDealerListingRepository _dealerListingRepository;
    private readonly IGiroMetricRepository _giroMetricRepository;
    private readonly IFleetProvider _fleetProvider;
    private readonly ITimeToSellCalculatorService _timeToSellCalculator;
    private readonly ILogger<RecalculateGiroMetricsCommandHandler> _logger;

    public RecalculateGiroMetricsCommandHandler(
        IDealerListingRepository dealerListingRepository,
        IGiroMetricRepository giroMetricRepository,
        IFleetProvider fleetProvider,
        ITimeToSellCalculatorService timeToSellCalculator,
        ILogger<RecalculateGiroMetricsCommandHandler> logger)
    {
        _dealerListingRepository = dealerListingRepository;
        _giroMetricRepository = giroMetricRepository;
        _fleetProvider = fleetProvider;
        _timeToSellCalculator = timeToSellCalculator;
        _logger = logger;
    }

    public async ValueTask<RecalculateGiroMetricsResultDto> Handle(RecalculateGiroMetricsCommand command, CancellationToken cancellationToken)
    {
        var stopwatch = Stopwatch.StartNew();
        _logger.LogInformation("[GiroEngine] Iniciando recálculo de métricas de giro. Região específica: {Region}", command.SpecificRegionDDD?.ToString() ?? "TODAS");

        var distinctPairs = await _dealerListingRepository.GetDistinctRegionModelsAsync(command.SpecificRegionDDD, cancellationToken);
        int createdCount = 0;
        int updatedCount = 0;

        foreach (var (regionDDD, vehicleModelId) in distinctPairs)
        {
            try
            {
                var activeListings = await _dealerListingRepository.GetActiveByRegionAndModelAsync(regionDDD, vehicleModelId, cancellationToken);
                var soldListings = await _dealerListingRepository.GetSoldByRegionAndModelAsync(regionDDD, vehicleModelId, 30, cancellationToken);
                var fleetCount = await _fleetProvider.GetFleetCountAsync(regionDDD, vehicleModelId, cancellationToken);

                int activeSupplyCount = activeListings.Count;
                int salesVolume30d = soldListings.Count;

                double timeToSellDays = 30.0;
                if (soldListings.Any())
                {
                    var validDays = soldListings
                        .Select(l => _timeToSellCalculator.Calculate(l, l.LastSeenAt))
                        .Where(r => r.IsValidForMetrics)
                        .Select(r => (double)r.DaysOnLot)
                        .ToList();

                    if (validDays.Any())
                    {
                        timeToSellDays = validDays.Average();
                    }
                    else
                    {
                        timeToSellDays = 60.0;
                    }
                }

                decimal salesScore = Math.Min(40.0m, salesVolume30d * 20.0m);
                decimal speedScore = Math.Max(0.0m, (60.0m - (decimal)timeToSellDays) * 0.8m);
                decimal fleetScore = Math.Min(20.0m, (fleetCount / 250.0m));

                decimal rawScore = salesScore + speedScore + fleetScore;
                decimal giroScore = Math.Round(Math.Clamp(rawScore, 0.0m, 100.0m), 1);

                // Verificar se já existe métrica para este par
                var existingMetrics = await _giroMetricRepository.GetByLocationAndModelAsync(
                    regionDDD: regionDDD,
                    vehicleModelId: vehicleModelId,
                    cancellationToken: cancellationToken);

                var existingMetric = existingMetrics.FirstOrDefault();

                if (existingMetric != null)
                {
                    existingMetric.Update(timeToSellDays, activeSupplyCount, salesVolume30d, giroScore);
                    await _giroMetricRepository.UpdateAsync(existingMetric, cancellationToken);
                    updatedCount++;
                }
                else
                {
                    var newMetric = GiroMetric.Create(
                        regionDDD: regionDDD,
                        vehicleModelId: vehicleModelId,
                        timeToSellDays: timeToSellDays,
                        activeSupplyCount: activeSupplyCount,
                        salesVolume30d: salesVolume30d,
                        giroScore: giroScore
                    );

                    await _giroMetricRepository.AddAsync(newMetric, cancellationToken);
                    createdCount++;
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[GiroEngine] Erro ao recalcular métricas para Região DDD {Region}, Modelo {ModelId}", regionDDD, vehicleModelId);
            }
        }

        stopwatch.Stop();
        _logger.LogInformation(
            "[GiroEngine] Recálculo finalizado em {ElapsedMs}ms. Pares processados: {Total}, Criados: {Created}, Atualizados: {Updated}",
            stopwatch.ElapsedMilliseconds,
            distinctPairs.Count,
            createdCount,
            updatedCount);

        return new RecalculateGiroMetricsResultDto(distinctPairs.Count, createdCount, updatedCount, stopwatch.Elapsed);
    }
}
