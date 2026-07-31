namespace GiroRapido.Application.Ingestion.Commands.UpdateListingsStatus;

public record UpdateListingsStatusResultDto(
    int TotalProcessed,
    int TotalActiveUpdated,
    int TotalMarkedAsSold
);
