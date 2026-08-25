using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Domain.Entities;

namespace GiroRapido.Application.Common.Interfaces;

public interface IDealerListingRepository
{
    Task<DealerListing?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<DealerListing?> GetByExternalIdAsync(string sourcePortal, string externalId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<DealerListing>> GetActiveByLocationAsync(int regionDDD, string? city = null, string? neighborhood = null, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<DealerListing>> GetActiveListingsByRegionAsync(int regionDDD, string? sourcePortal = null, int limit = 2000, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<DealerListing>> GetActiveByRegionAndModelAsync(int regionDDD, Guid vehicleModelId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<DealerListing>> GetSoldByRegionAndModelAsync(int regionDDD, Guid vehicleModelId, int daysPeriod = 30, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<(int RegionDDD, Guid VehicleModelId)>> GetDistinctRegionModelsAsync(int? specificRegionDDD = null, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<DealerListing>> GetInactiveActiveListingsAsync(DateTime cutoffDate, CancellationToken cancellationToken = default);
    Task AddAsync(DealerListing listing, CancellationToken cancellationToken = default);
    Task UpdateAsync(DealerListing listing, CancellationToken cancellationToken = default);
}
