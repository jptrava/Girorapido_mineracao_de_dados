using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;

namespace GiroRapido.Application.Ingestion.Queries.GetActiveListings;

public class GetActiveListingsQueryHandler : IQueryHandler<GetActiveListingsQuery, IReadOnlyList<ActiveListingItemDto>>
{
    private readonly IDealerListingRepository _dealerListingRepository;

    public GetActiveListingsQueryHandler(IDealerListingRepository dealerListingRepository)
    {
        _dealerListingRepository = dealerListingRepository;
    }

    public async ValueTask<IReadOnlyList<ActiveListingItemDto>> Handle(GetActiveListingsQuery query, CancellationToken cancellationToken)
    {
        if (query.RegionDDD < 11 || query.RegionDDD > 99)
            throw new ArgumentOutOfRangeException(nameof(query.RegionDDD), "DDD da região é inválido.");

        var activeListings = await _dealerListingRepository.GetActiveListingsByRegionAsync(
            query.RegionDDD,
            query.SourcePortal,
            query.Limit,
            cancellationToken);

        return activeListings
            .Where(l => !string.IsNullOrWhiteSpace(l.Url))
            .Select(l => new ActiveListingItemDto(
                Id: l.Id,
                ExternalId: l.ExternalId,
                SourcePortal: l.SourcePortal,
                DealerName: l.DealerName,
                Price: l.Price,
                RegionDDD: l.RegionDDD,
                City: l.City,
                Url: l.Url!
            )).ToList();
    }

    private static string BuildListingUrl(string sourcePortal, string externalId)
    {
        if (string.IsNullOrWhiteSpace(sourcePortal)) return string.Empty;

        return sourcePortal.ToLowerInvariant() switch
        {
            "webmotors" => $"https://www.webmotors.com.br/comprar/{externalId}",
            "olx" => $"https://sp.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/{externalId}",
            _ => $"https://www.{sourcePortal.ToLowerInvariant()}.com.br/anuncio/{externalId}"
        };
    }
}
