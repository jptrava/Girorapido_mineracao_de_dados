using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Mediator;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Application.Ingestion.Commands.IngestListings;

public class IngestListingsCommandHandler : ICommandHandler<IngestListingsCommand, IngestListingsResultDto>
{
    private readonly IVehicleModelRepository _vehicleModelRepository;
    private readonly IDealerListingRepository _dealerListingRepository;
    private readonly IRedisQueueService? _redisQueueService;
    private readonly IVehicleNormalizerService? _vehicleNormalizer;
    private readonly ILogger<IngestListingsCommandHandler>? _logger;

    public IngestListingsCommandHandler(
        IVehicleModelRepository vehicleModelRepository,
        IDealerListingRepository dealerListingRepository,
        IRedisQueueService? redisQueueService = null,
        IVehicleNormalizerService? vehicleNormalizer = null,
        ILogger<IngestListingsCommandHandler>? logger = null)
    {
        _vehicleModelRepository = vehicleModelRepository;
        _dealerListingRepository = dealerListingRepository;
        _redisQueueService = redisQueueService;
        _vehicleNormalizer = vehicleNormalizer;
        _logger = logger;
    }

    public async ValueTask<IngestListingsResultDto> Handle(IngestListingsCommand command, CancellationToken cancellationToken)
    {
        if (command.Listings == null || !command.Listings.Any())
            return new IngestListingsResultDto(0, 0, 0);

        int received = command.Listings.Count;
        int processed = 0;
        int failed = 0;

        // Option 1: Publish to Redis Stream for ultra-low latency ingestion if queue service is active and not direct processing
        if (!command.DirectProcessing && _redisQueueService != null)
        {
            try
            {
                await _redisQueueService.EnqueueListingBatchAsync(command.Listings, cancellationToken);
                return new IngestListingsResultDto(received, received, 0);
            }
            catch
            {
                // Fallback to direct DB processing if Redis buffer is unreachable
            }
        }

        foreach (var item in command.Listings)
        {
            try
            {
                var norm = _vehicleNormalizer?.Normalize(item.Brand, item.Model, item.Version);
                string brand = norm?.NormalizedBrand ?? item.Brand;
                string model = norm?.NormalizedModel ?? item.Model;
                string version = norm?.NormalizedVersion ?? item.Version;

                // 1. Resolve or create VehicleModel
                VehicleModel? vehicleModel = null;

                if (!string.IsNullOrWhiteSpace(item.FipeCode))
                {
                    vehicleModel = await _vehicleModelRepository.GetByFipeCodeAsync(item.FipeCode, cancellationToken);
                }

                if (vehicleModel == null)
                {
                    var searchResults = await _vehicleModelRepository.SearchAsync(brand, model, item.EffectiveModelYear, cancellationToken);
                    vehicleModel = searchResults.FirstOrDefault();
                }

                if (vehicleModel == null)
                {
                    vehicleModel = VehicleModel.Create(
                        brand: brand,
                        model: model,
                        version: version,
                        modelYear: item.EffectiveModelYear,
                        fipeCode: item.FipeCode ?? "",
                        category: item.Category
                    );

                    await _vehicleModelRepository.AddAsync(vehicleModel, cancellationToken);
                }

                // 2. Resolve or create/update DealerListing
                var existingListing = await _dealerListingRepository.GetByExternalIdAsync(item.SourcePortal, item.ExternalId, cancellationToken);

                if (existingListing != null)
                {
                    existingListing.UpdateDetails(item.Price, item.Mileage, DateTime.UtcNow, item.DealerName, item.Url);
                    await _dealerListingRepository.UpdateAsync(existingListing, cancellationToken);
                }
                else
                {
                    var newListing = DealerListing.Create(
                        sourcePortal: item.SourcePortal,
                        externalId: item.ExternalId,
                        dealerName: item.DealerName,
                        price: item.Price,
                        mileage: item.Mileage,
                        regionDDD: item.RegionDDD,
                        vehicleModelId: vehicleModel.Id,
                        city: item.City,
                        neighborhood: item.Neighborhood,
                        state: item.State,
                        zipCode: item.ZipCode,
                        url: item.Url
                    );

                    await _dealerListingRepository.AddAsync(newListing, cancellationToken);
                }

                processed++;
            }
            catch (Exception ex)
            {
                _logger?.LogError(ex, "[IngestListings] Erro ao processar anúncio {SourcePortal}/{ExternalId}: {Message}", item.SourcePortal, item.ExternalId, ex.Message);
                failed++;
            }
        }

        return new IngestListingsResultDto(received, processed, failed);
    }
}
