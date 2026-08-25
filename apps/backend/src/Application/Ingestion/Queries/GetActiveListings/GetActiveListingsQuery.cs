using System.Collections.Generic;
using Mediator;

namespace GiroRapido.Application.Ingestion.Queries.GetActiveListings;

public record GetActiveListingsQuery(
    int RegionDDD = 11,
    string? SourcePortal = null,
    int Limit = 2000
) : IQuery<IReadOnlyList<ActiveListingItemDto>>;
