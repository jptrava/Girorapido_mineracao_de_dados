using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Ingestion.Commands.IngestListings;

namespace GiroRapido.Application.Common.Interfaces;

public interface IRedisQueueService
{
    /// <summary>
    /// Enfileira uma rajada de anúncios raspados pelo n8n no Redis Stream para processamento de altíssima velocidade.
    /// </summary>
    /// <param name="listings">Lista de DTOs de anúncios</param>
    /// <param name="cancellationToken">Token de cancelamento</param>
    /// <returns>ID da mensagem gerada no Redis Stream</returns>
    Task<string> EnqueueListingBatchAsync(IReadOnlyList<IngestListingItemDto> listings, CancellationToken cancellationToken = default);
    Task<RedisStreamBatchMessage?> DequeueListingBatchAsync(string consumerGroup = "giro:ingestion:group", string consumerName = "worker-1", CancellationToken cancellationToken = default);
    Task AcknowledgeMessageAsync(string messageId, string consumerGroup = "giro:ingestion:group", CancellationToken cancellationToken = default);
}

public record RedisStreamBatchMessage(
    string MessageId,
    IReadOnlyList<IngestListingItemDto> Listings
);
