namespace GiroRapido.Application.Ingestion.Commands.IngestListings;

public record IngestListingsResultDto(
    int ReceivedCount,
    int ProcessedCount,
    int FailedCount
);
