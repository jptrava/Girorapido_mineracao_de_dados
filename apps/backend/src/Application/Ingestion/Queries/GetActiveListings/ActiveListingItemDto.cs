using System;

namespace GiroRapido.Application.Ingestion.Queries.GetActiveListings;

public record ActiveListingItemDto(
    Guid Id,
    string ExternalId,
    string SourcePortal,
    string DealerName,
    decimal Price,
    int RegionDDD,
    string? City,
    string Url
);
