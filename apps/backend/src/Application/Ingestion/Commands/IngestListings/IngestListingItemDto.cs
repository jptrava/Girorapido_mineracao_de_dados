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
    int ModelYear = 0,
    string? FipeCode = null,
    int RegionDDD = 11,
    string? City = null,
    string? Neighborhood = null,
    string State = "SP",
    string? ZipCode = null,
    string? Url = null,
    string? Category = null,
    DateTime? ScrapedAt = null,
    int? Year = null
)
{
    public int EffectiveModelYear => ModelYear > 0 ? ModelYear : (Year.HasValue && Year.Value > 0 ? Year.Value : DateTime.UtcNow.Year);
}
