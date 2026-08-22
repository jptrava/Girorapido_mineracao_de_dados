using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using GiroRapido.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace GiroRapido.Infrastructure.Persistence.Repositories;

public class DealerListingRepository : IDealerListingRepository
{
    private readonly GiroDbContext _dbContext;

    public DealerListingRepository(GiroDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<DealerListing?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _dbContext.DealerListings
            .FirstOrDefaultAsync(l => l.Id == id, cancellationToken);
    }

    public async Task<DealerListing?> GetByExternalIdAsync(string sourcePortal, string externalId, CancellationToken cancellationToken = default)
    {
        return await _dbContext.DealerListings
            .FirstOrDefaultAsync(l => l.SourcePortal == sourcePortal && l.ExternalId == externalId, cancellationToken);
    }

    public async Task<IReadOnlyList<DealerListing>> GetActiveByLocationAsync(int regionDDD, string? city = null, string? neighborhood = null, CancellationToken cancellationToken = default)
    {
        var query = _dbContext.DealerListings
            .Where(l => l.Status == ListingStatus.Active && l.RegionDDD == regionDDD);

        if (!string.IsNullOrWhiteSpace(city))
        {
            query = query.Where(l => l.City != null && l.City.ToLower() == city.Trim().ToLower());

            if (!string.IsNullOrWhiteSpace(neighborhood))
            {
                query = query.Where(l => l.Neighborhood != null && l.Neighborhood.ToLower() == neighborhood.Trim().ToLower());
            }
        }

        return await query.ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DealerListing>> GetActiveListingsByRegionAsync(int regionDDD, string? sourcePortal = null, int limit = 2000, CancellationToken cancellationToken = default)
    {
        var query = _dbContext.DealerListings
            .Where(l => l.Status == ListingStatus.Active && l.RegionDDD == regionDDD);

        if (!string.IsNullOrWhiteSpace(sourcePortal))
        {
            query = query.Where(l => l.SourcePortal.ToLower() == sourcePortal.Trim().ToLower());
        }

        return await query
            .OrderByDescending(l => l.LastSeenAt)
            .Take(Math.Clamp(limit, 1, 10000))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DealerListing>> GetActiveByRegionAndModelAsync(int regionDDD, Guid vehicleModelId, CancellationToken cancellationToken = default)
    {
        return await _dbContext.DealerListings
            .Where(l => l.Status == ListingStatus.Active && l.RegionDDD == regionDDD && l.VehicleModelId == vehicleModelId)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<DealerListing>> GetSoldByRegionAndModelAsync(int regionDDD, Guid vehicleModelId, int daysPeriod = 30, CancellationToken cancellationToken = default)
    {
        var cutoffDate = DateTime.UtcNow.AddDays(-daysPeriod);

        return await _dbContext.DealerListings
            .Where(l => l.Status == ListingStatus.Sold && l.RegionDDD == regionDDD && l.VehicleModelId == vehicleModelId && l.LastSeenAt >= cutoffDate)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<(int RegionDDD, Guid VehicleModelId)>> GetDistinctRegionModelsAsync(int? specificRegionDDD = null, CancellationToken cancellationToken = default)
    {
        var query = _dbContext.DealerListings.AsNoTracking();

        if (specificRegionDDD.HasValue)
        {
            query = query.Where(l => l.RegionDDD == specificRegionDDD.Value);
        }

        var results = await query
            .Select(l => new { l.RegionDDD, l.VehicleModelId })
            .Distinct()
            .ToListAsync(cancellationToken);

        return results.Select(r => (r.RegionDDD, r.VehicleModelId)).ToList();
    }

    public async Task<IReadOnlyList<DealerListing>> GetInactiveActiveListingsAsync(DateTime cutoffDate, CancellationToken cancellationToken = default)
    {
        return await _dbContext.DealerListings
            .Where(l => l.Status == ListingStatus.Active && l.LastSeenAt < cutoffDate)
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(DealerListing listing, CancellationToken cancellationToken = default)
    {
        await _dbContext.DealerListings.AddAsync(listing, cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task UpdateAsync(DealerListing listing, CancellationToken cancellationToken = default)
    {
        _dbContext.DealerListings.Update(listing);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }
}
