using GiroRapido.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace GiroRapido.Infrastructure.Persistence;

public class GiroDbContext : DbContext
{
    public GiroDbContext(DbContextOptions<GiroDbContext> options) : base(options)
    {
    }

    public DbSet<VehicleModel> VehicleModels => Set<VehicleModel>();
    public DbSet<DealerListing> DealerListings => Set<DealerListing>();
    public DbSet<GiroMetric> GiroMetrics => Set<GiroMetric>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(GiroDbContext).Assembly);
    }
}
