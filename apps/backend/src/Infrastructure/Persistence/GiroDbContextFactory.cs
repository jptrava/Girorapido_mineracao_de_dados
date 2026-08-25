using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace GiroRapido.Infrastructure.Persistence;

public class GiroDbContextFactory : IDesignTimeDbContextFactory<GiroDbContext>
{
    public GiroDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<GiroDbContext>();
        
        var connectionString = "Host=localhost;Database=girorapido_db;Username=postgres;Password=postgres";
        
        optionsBuilder.UseNpgsql(connectionString, npgsqlOptions =>
            npgsqlOptions.MigrationsAssembly(typeof(GiroDbContext).Assembly.FullName));

        return new GiroDbContext(optionsBuilder.Options);
    }
}
