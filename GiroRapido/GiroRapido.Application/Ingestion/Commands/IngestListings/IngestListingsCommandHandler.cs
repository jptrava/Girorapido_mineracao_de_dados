using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Mediator;

namespace GiroRapido.Application.Ingestion.Commands.IngestListings;

public class IngestListingsCommandHandler : ICommandHandler<IngestListingsCommand, IngestListingsResultDto>
{
    private readonly IVehicleModelRepository _vehicleModelRepository;
    private readonly IDealerListingRepository _dealerListingRepository;
    private readonly IRedisQueueService? _redisQueueService;

    public IngestListingsCommandHandler(
        IVehicleModelRepository vehicleModelRepository,
        IDealerListingRepository dealerListingRepository,
        IRedisQueueService? redisQueueService = null)
    {
        _vehicleModelRepository = vehicleModelRepository;
        _dealerListingRepository = dealerListingRepository;
        _redisQueueService = redisQueueService;
    }

    public async ValueTask<IngestListingsResultDto> Handle(IngestListingsCommand command, CancellationToken cancellationToken)
    {
        if (command.Listings == null || !command.Listings.Any())
            return new IngestListingsResultDto(0, 0, 0);

        int received = command.Listings.Count;
        int processed = 0;
        int failed = 0;

        // Option 1: Publish to Redis Stream for ultra-low latency ingestion if queue service is active
        if (_redisQueueService != null)
        {
            try
            {
                await _redisQueueService.EnqueueListingBatchAsync(command.Listings, cancellationToken);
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
                // 1. Resolve or create VehicleModel
                VehicleModel? vehicleModel = null;

                if (!string.IsNullOrWhiteSpace(item.FipeCode))
                {
                    vehicleModel = await _vehicleModelRepository.GetByFipeCodeAsync(item.FipeCode, cancellationToken);
                }

                if (vehicleModel == null)
                {
                    var searchResults = await _vehicleModelRepository.SearchAsync(item.Brand, item.Model, item.ModelYear, cancellationToken);
                    vehicleModel = searchResults.FirstOrDefault();
                }

                if (vehicleModel == null)
                {
                    vehicleModel = VehicleModel.Create(
                        brand: item.Brand,
                        model: item.Model,
                        version: item.Version,
                        modelYear: item.ModelYear,
                        fipeCode: item.FipeCode,
                        category: item.Category
                    );

                    await _vehicleModelRepository.AddAsync(vehicleModel, cancellationToken);
                }

                // 2. Resolve or create/update DealerListing
                var existingListing = await _dealerListingRepository.GetByExternalIdAsync(item.SourcePortal, item.ExternalId, cancellationToken);

                if (existingListing != null)
                {
                    existingListing.Touch(DateTime.UtcNow);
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
                        zipCode: item.ZipCode
                    );

                    await _dealerListingRepository.AddAsync(newListing, cancellationToken);
                }

                processed++;
            }
            catch
            {
                failed++;
            }
        }

        return new IngestListingsResultDto(received, processed, failed);
    }
}
