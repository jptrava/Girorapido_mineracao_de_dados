using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;

namespace GiroRapido.Application.Ingestion.Commands.UpdateListingsStatus;

public class UpdateListingsStatusCommandHandler : ICommandHandler<UpdateListingsStatusCommand, UpdateListingsStatusResultDto>
{
    private readonly IDealerListingRepository _dealerListingRepository;

    public UpdateListingsStatusCommandHandler(IDealerListingRepository dealerListingRepository)
    {
        _dealerListingRepository = dealerListingRepository;
    }

    public async ValueTask<UpdateListingsStatusResultDto> Handle(UpdateListingsStatusCommand command, CancellationToken cancellationToken)
    {
        if (command.Updates == null || !command.Updates.Any())
            return new UpdateListingsStatusResultDto(0, 0, 0);

        int totalProcessed = command.Updates.Count;
        int activeUpdated = 0;
        int markedAsSold = 0;
        var now = DateTime.UtcNow;

        foreach (var item in command.Updates)
        {
            if (string.IsNullOrWhiteSpace(item.ExternalId) || string.IsNullOrWhiteSpace(item.SourcePortal))
                continue;

            var listing = await _dealerListingRepository.GetByExternalIdAsync(item.SourcePortal, item.ExternalId, cancellationToken);
            if (listing == null)
                continue;

            if (!item.IsAlive || item.StatusCode == 404)
            {
                listing.MarkAsSold(now);
                await _dealerListingRepository.UpdateAsync(listing, cancellationToken);
                markedAsSold++;
            }
            else
            {
                listing.Touch(now);
                await _dealerListingRepository.UpdateAsync(listing, cancellationToken);
                activeUpdated++;
            }
        }

        return new UpdateListingsStatusResultDto(totalProcessed, activeUpdated, markedAsSold);
    }
}
