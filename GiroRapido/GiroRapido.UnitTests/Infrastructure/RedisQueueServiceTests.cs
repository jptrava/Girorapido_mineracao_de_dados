using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Ingestion.Commands.IngestListings;
using GiroRapido.Infrastructure.Services;
using NSubstitute;
using StackExchange.Redis;
using Xunit;

namespace GiroRapido.UnitTests.Infrastructure;

public class RedisQueueServiceTests
{
    private readonly IConnectionMultiplexer _redisMock;
    private readonly IDatabase _dbMock;
    private readonly RedisQueueService _service;

    public RedisQueueServiceTests()
    {
        _redisMock = Substitute.For<IConnectionMultiplexer>();
        _dbMock = Substitute.For<IDatabase>();
        _redisMock.GetDatabase(Arg.Any<int>(), Arg.Any<object?>()).ReturnsForAnyArgs(_dbMock);
        _service = new RedisQueueService(_redisMock);
    }

    [Fact]
    public async Task EnqueueListingBatchAsync_WithValidBatch_ShouldPublishToRedisStream()
    {
        // Arrange
        var expectedMessageId = new RedisValue("1700000000000-0");
        _dbMock.StreamAddAsync(default, default!).ReturnsForAnyArgs(Task.FromResult(expectedMessageId));

        var items = new List<IngestListingItemDto>
        {
            new IngestListingItemDto("OLX", "OLX-99", "Dealer A", 50000m, 10000, "Fiat", "Argo", "1.0", 2022, "001452-1", 11, "São Paulo", "Ipiranga")
        };

        // Act
        var result = await _service.EnqueueListingBatchAsync(items);

        // Assert
        result.Should().Be("1700000000000-0");
    }

    [Fact]
    public async Task EnqueueListingBatchAsync_WithEmptyList_ShouldReturnEmptyStringWithoutCallingRedis()
    {
        // Act
        var result = await _service.EnqueueListingBatchAsync(new List<IngestListingItemDto>());

        // Assert
        result.Should().BeEmpty();
        await _dbMock.DidNotReceive().StreamAddAsync(
            Arg.Any<RedisKey>(),
            Arg.Any<NameValueEntry[]>()
        );
    }

    [Fact]
    public async Task DequeueListingBatchAsync_WhenStreamEmpty_ShouldReturnNull()
    {
        // Arrange
        _dbMock.StreamReadGroupAsync((RedisKey)default!, default!, default!, default!)
            .ReturnsForAnyArgs(Task.FromResult(Array.Empty<StreamEntry>()));

        // Act
        var result = await _service.DequeueListingBatchAsync();

        // Assert
        result.Should().BeNull();
    }

    [Fact]
    public async Task DequeueListingBatchAsync_WhenMessagePresent_ShouldDeserializePayload()
    {
        // Arrange
        var messageId = "1700000000001-0";
        var items = new List<IngestListingItemDto>
        {
            new IngestListingItemDto("OLX", "123", "Loja X", 100000m, 5000, "VW", "Polo", "TSI", 2023, null, 11)
        };
        var payloadJson = System.Text.Json.JsonSerializer.Serialize(items);
        var entries = new[]
        {
            new StreamEntry(messageId, new NameValueEntry[]
            {
                new NameValueEntry("batch_size", 1),
                new NameValueEntry("enqueued_at", DateTime.UtcNow.ToString("o")),
                new NameValueEntry("payload", payloadJson)
            })
        };

        _dbMock.StreamReadGroupAsync((RedisKey)default!, default!, default!, default!)
            .ReturnsForAnyArgs(Task.FromResult(entries));

        // Act
        var result = await _service.DequeueListingBatchAsync();

        // Assert
        result.Should().NotBeNull();
        result!.MessageId.Should().Be(messageId);
        result.Listings.Should().HaveCount(1);
        result.Listings[0].ExternalId.Should().Be("123");
        result.Listings[0].Brand.Should().Be("VW");
    }

    [Fact]
    public async Task AcknowledgeMessageAsync_ShouldInvokeStreamAcknowledge()
    {
        // Act
        await _service.AcknowledgeMessageAsync("1700000000001-0");

        // Assert
        await _dbMock.Received(1).StreamAcknowledgeAsync(
            RedisQueueService.StreamKey,
            "giro:ingestion:group",
            "1700000000001-0",
            Arg.Any<CommandFlags>()
        );
    }
}
