using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace GiroRapido.Infrastructure.Persistence.Repositories;

public class GiroMetricRepository : IGiroMetricRepository
{
    private readonly GiroDbContext _dbContext;

    public GiroMetricRepository(GiroDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<GiroMetric?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _dbContext.GiroMetrics
            .FirstOrDefaultAsync(m => m.Id == id, cancellationToken);
    }

    public async Task<IReadOnlyList<GiroMetric>> GetByLocationAndModelAsync(int regionDDD, string? city = null, string? neighborhood = null, Guid? vehicleModelId = null, CancellationToken cancellationToken = default)
    {
        var query = _dbContext.GiroMetrics
            .Where(m => m.RegionDDD == regionDDD);

        if (!string.IsNullOrWhiteSpace(city))
        {
            query = query.Where(m => m.City != null && m.City.ToLower() == city.Trim().ToLower());

            if (!string.IsNullOrWhiteSpace(neighborhood))
            {
                query = query.Where(m => m.Neighborhood != null && m.Neighborhood.ToLower() == neighborhood.Trim().ToLower());
            }
        }

        if (vehicleModelId.HasValue)
        {
            query = query.Where(m => m.VehicleModelId == vehicleModelId.Value);
        }

        return await query
            .OrderByDescending(m => m.GiroScore)
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(GiroMetric giroMetric, CancellationToken cancellationToken = default)
    {
        await _dbContext.GiroMetrics.AddAsync(giroMetric, cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task UpdateAsync(GiroMetric giroMetric, CancellationToken cancellationToken = default)
    {
        _dbContext.GiroMetrics.Update(giroMetric);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }
}
