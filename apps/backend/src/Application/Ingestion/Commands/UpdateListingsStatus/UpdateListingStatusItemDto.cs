namespace GiroRapido.Application.Ingestion.Commands.UpdateListingsStatus;

public record UpdateListingStatusItemDto(
    string ExternalId,
    string SourcePortal,
    bool IsAlive,
    int StatusCode = 200
);
