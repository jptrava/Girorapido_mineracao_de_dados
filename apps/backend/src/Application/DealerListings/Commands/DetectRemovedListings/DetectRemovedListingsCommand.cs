using Mediator;

namespace GiroRapido.Application.DealerListings.Commands.DetectRemovedListings;

public record DetectRemovedListingsCommand(int InactiveThresholdHours = 48) : ICommand<DetectRemovedListingsResultDto>;

public record DetectRemovedListingsResultDto(
    int CheckedCount,
    int MarkedAsSoldCount,
    int GhostCount
);
