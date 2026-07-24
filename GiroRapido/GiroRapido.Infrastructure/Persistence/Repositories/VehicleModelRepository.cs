using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace GiroRapido.Infrastructure.Persistence.Repositories;

public class VehicleModelRepository : IVehicleModelRepository
{
    private readonly GiroDbContext _dbContext;

    public VehicleModelRepository(GiroDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<VehicleModel?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        return await _dbContext.VehicleModels
            .FirstOrDefaultAsync(v => v.Id == id, cancellationToken);
    }

    public async Task<VehicleModel?> GetByFipeCodeAsync(string fipeCode, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(fipeCode))
            return null;

        return await _dbContext.VehicleModels
            .FirstOrDefaultAsync(v => v.FipeCode == fipeCode.Trim(), cancellationToken);
    }

    public async Task<IReadOnlyList<VehicleModel>> SearchAsync(string? brand, string? model, int? year, CancellationToken cancellationToken = default)
    {
        var query = _dbContext.VehicleModels.AsQueryable();

        if (!string.IsNullOrWhiteSpace(brand))
            query = query.Where(v => v.Brand.ToLower().Contains(brand.Trim().ToLower()));

        if (!string.IsNullOrWhiteSpace(model))
            query = query.Where(v => v.Model.ToLower().Contains(model.Trim().ToLower()));

        if (year.HasValue)
            query = query.Where(v => v.ModelYear == year.Value);

        return await query.ToListAsync(cancellationToken);
    }

    public async Task AddAsync(VehicleModel vehicleModel, CancellationToken cancellationToken = default)
    {
        await _dbContext.VehicleModels.AddAsync(vehicleModel, cancellationToken);
        await _dbContext.SaveChangesAsync(cancellationToken);
    }
}
