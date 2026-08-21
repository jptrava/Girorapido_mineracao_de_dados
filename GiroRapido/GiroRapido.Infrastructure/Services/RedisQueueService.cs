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

    public async Task<RedisStreamBatchMessage?> DequeueListingBatchAsync(string consumerGroup = "giro:ingestion:group", string consumerName = "worker-1", CancellationToken cancellationToken = default)
    {
        var db = _redis.GetDatabase();

        try
        {
            var entries = await db.StreamReadGroupAsync(
                StreamKey,
                consumerGroup,
                consumerName,
                StreamPosition.NewMessages,
                count: 1
            );

            if (entries == null || entries.Length == 0)
                return null;

            var entry = entries[0];
            string? payloadJson = null;

            foreach (var nameValue in entry.Values)
            {
                if (string.Equals((string?)nameValue.Name, "payload", StringComparison.OrdinalIgnoreCase))
                {
                    payloadJson = (string?)nameValue.Value;
                    break;
                }
            }

            if (string.IsNullOrEmpty(payloadJson))
                return null;

            var options = new JsonSerializerOptions { PropertyNameCaseInsensitive = true };
            var listings = JsonSerializer.Deserialize<List<IngestListingItemDto>>(payloadJson, options);
            if (listings == null || listings.Count == 0)
                return null;

            return new RedisStreamBatchMessage(entry.Id.ToString(), listings);
        }
        catch (RedisServerException ex) when (ex.Message.Contains("NOGROUP", StringComparison.OrdinalIgnoreCase) || ex.Message.Contains("No such key", StringComparison.OrdinalIgnoreCase))
        {
            try
            {
                await db.StreamCreateConsumerGroupAsync(StreamKey, consumerGroup, "0-0", createStream: true);
            }
            catch
            {
                // Safe ignore if group created concurrently
            }

            return null;
        }
    }

    public async Task AcknowledgeMessageAsync(string messageId, string consumerGroup = "giro:ingestion:group", CancellationToken cancellationToken = default)
    {
        var db = _redis.GetDatabase();
        await db.StreamAcknowledgeAsync(StreamKey, consumerGroup, messageId);
    }
}
