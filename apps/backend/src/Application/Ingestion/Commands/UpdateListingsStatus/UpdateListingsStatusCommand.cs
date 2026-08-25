using System.Collections.Generic;
using Mediator;

namespace GiroRapido.Application.Ingestion.Commands.UpdateListingsStatus;

public record UpdateListingsStatusCommand(
    IReadOnlyList<UpdateListingStatusItemDto> Updates
) : ICommand<UpdateListingsStatusResultDto>;
