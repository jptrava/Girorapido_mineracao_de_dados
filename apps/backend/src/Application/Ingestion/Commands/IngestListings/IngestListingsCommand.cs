using System.Collections.Generic;
using Mediator;

namespace GiroRapido.Application.Ingestion.Commands.IngestListings;

public record IngestListingsCommand(
    IReadOnlyList<IngestListingItemDto> Listings,
    bool DirectProcessing = false
) : ICommand<IngestListingsResultDto>;
