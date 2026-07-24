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
        _redisMock.GetDatabase(Arg.Any<int>(), Arg.Any<object>()).Returns(_dbMock);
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
}
