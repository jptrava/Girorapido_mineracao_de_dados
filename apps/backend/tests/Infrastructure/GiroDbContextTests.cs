using System;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Domain.Entities;
using GiroRapido.Infrastructure.Persistence;
using GiroRapido.Infrastructure.Persistence.Repositories;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace GiroRapido.UnitTests.Infrastructure;

public class GiroDbContextTests
{
    private GiroDbContext CreateInMemoryDbContext()
    {
        var options = new DbContextOptionsBuilder<GiroDbContext>()
            .UseInMemoryDatabase(databaseName: Guid.NewGuid().ToString())
            .Options;

        return new GiroDbContext(options);
    }

    [Fact]
    public async Task VehicleModelRepository_AddAndSearch_ShouldPersistAndRetrieveCorrectly()
    {
        // Arrange
        using var dbContext = CreateInMemoryDbContext();
        var repository = new VehicleModelRepository(dbContext);

        var model = VehicleModel.Create("Volkswagen", "Polo", "1.0 TSI", 2022, "005481-0", "Hatch");

        // Act
        await repository.AddAsync(model, CancellationToken.None);
        var retrievedByFipe = await repository.GetByFipeCodeAsync("005481-0", CancellationToken.None);
        var searchResults = await repository.SearchAsync("Volkswagen", "Polo", 2022, CancellationToken.None);

        // Assert
        retrievedByFipe.Should().NotBeNull();
        retrievedByFipe!.Brand.Should().Be("Volkswagen");
        retrievedByFipe.Model.Should().Be("Polo");

        searchResults.Should().HaveCount(1);
        searchResults[0].FipeCode.Should().Be("005481-0");
    }

    [Fact]
    public async Task DealerListingRepository_GetActiveByLocation_ShouldSupportCityAndNeighborhoodFiltering()
    {
        // Arrange
        using var dbContext = CreateInMemoryDbContext();
        var vehicleRepo = new VehicleModelRepository(dbContext);
        var listingRepo = new DealerListingRepository(dbContext);

        var vehicleModel = VehicleModel.Create("Fiat", "Argo", "1.0 Drive", 2021, "001452-1");
        await vehicleRepo.AddAsync(vehicleModel, CancellationToken.None);

        var listing1 = DealerListing.Create(
            "OLX", "OLX-1", "Store SP", 48000m, 30000, 11, vehicleModel.Id,
            city: "São Paulo", neighborhood: "Alto do Ipiranga"
        );

        var listing2 = DealerListing.Create(
            "Webmotors", "WM-2", "Store Mogi", 49000m, 25000, 11, vehicleModel.Id,
            city: "Mogi das Cruzes", neighborhood: "Centro"
        );

        await listingRepo.AddAsync(listing1, CancellationToken.None);
        await listingRepo.AddAsync(listing2, CancellationToken.None);

        // Act - Query specific to Alto do Ipiranga
        var ipirangaListings = await listingRepo.GetActiveByLocationAsync(11, "São Paulo", "Alto do Ipiranga", CancellationToken.None);

        // Act - Query fallback for DDD 11
        var allDDD11Listings = await listingRepo.GetActiveByLocationAsync(11, cancellationToken: CancellationToken.None);

        // Assert
        ipirangaListings.Should().HaveCount(1);
        ipirangaListings[0].Neighborhood.Should().Be("Alto do Ipiranga");

        allDDD11Listings.Should().HaveCount(2);
    }

    [Fact]
    public async Task GiroMetricRepository_GetByLocationAndModel_ShouldOrderByGiroScoreDescending()
    {
        // Arrange
        using var dbContext = CreateInMemoryDbContext();
        var vehicleRepo = new VehicleModelRepository(dbContext);
        var metricRepo = new GiroMetricRepository(dbContext);

        var vehicle1 = VehicleModel.Create("Chevrolet", "Onix", "1.0", 2020, "004455-1");
        var vehicle2 = VehicleModel.Create("Hyundai", "HB20", "1.0", 2020, "002233-2");
        await vehicleRepo.AddAsync(vehicle1, CancellationToken.None);
        await vehicleRepo.AddAsync(vehicle2, CancellationToken.None);

        var metric1 = GiroMetric.Create(11, vehicle1.Id, 15.0, 10, 20, 80.0m, "São Paulo", "Alto do Ipiranga");
        var metric2 = GiroMetric.Create(11, vehicle2.Id, 8.0, 5, 25, 95.0m, "São Paulo", "Alto do Ipiranga");

        await metricRepo.AddAsync(metric1, CancellationToken.None);
        await metricRepo.AddAsync(metric2, CancellationToken.None);

        // Act
        var result = await metricRepo.GetByLocationAndModelAsync(11, "São Paulo", "Alto do Ipiranga", null, CancellationToken.None);

        // Assert
        result.Should().HaveCount(2);
        result[0].GiroScore.Should().Be(95.0m); // HB20 higher score comes first
        result[1].GiroScore.Should().Be(80.0m);
    }
}
