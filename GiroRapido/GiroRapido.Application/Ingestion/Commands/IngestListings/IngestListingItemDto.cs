namespace GiroRapido.Application.Ingestion.Commands.IngestListings;

public record IngestListingItemDto(
    string SourcePortal,
    string ExternalId,
    string DealerName,
    decimal Price,
    int Mileage,
    string Brand,
    string Model,
    string Version,
    int ModelYear,
    string? FipeCode = null,
    int RegionDDD = 11,
    string? City = null,
    string? Neighborhood = null,
    string State = "SP",
    string? ZipCode = null,
    string? Url = null,
    string? Category = null,
    DateTime? ScrapedAt = null
);
