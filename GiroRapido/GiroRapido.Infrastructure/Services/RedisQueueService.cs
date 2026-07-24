using System;
using System.Collections.Generic;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.Ingestion.Commands.IngestListings;
using StackExchange.Redis;

namespace GiroRapido.Infrastructure.Services;

public class RedisQueueService : IRedisQueueService
{
    public const string StreamKey = "giro:listings:stream";
    private readonly IConnectionMultiplexer _redis;

    public RedisQueueService(IConnectionMultiplexer redis)
    {
        _redis = redis;
    }

    public async Task<string> EnqueueListingBatchAsync(IReadOnlyList<IngestListingItemDto> listings, CancellationToken cancellationToken = default)
    {
        if (listings == null || listings.Count == 0)
            return string.Empty;

        var db = _redis.GetDatabase();
        var jsonPayload = JsonSerializer.Serialize(listings);

        var messageId = await db.StreamAddAsync(
            StreamKey,
            new NameValueEntry[]
            {
                new NameValueEntry("batch_size", listings.Count),
                new NameValueEntry("enqueued_at", DateTime.UtcNow.ToString("o")),
                new NameValueEntry("payload", jsonPayload)
            }
        );

        return messageId.ToString();
    }
}
