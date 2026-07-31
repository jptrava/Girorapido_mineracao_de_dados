using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using FluentAssertions;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Application.Ingestion.Commands.IngestListings;
using GiroRapido.Infrastructure.BackgroundServices;
using Mediator;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using NSubstitute;
using Xunit;

namespace GiroRapido.UnitTests.Infrastructure;

public class ListingsIngestionWorkerTests
{
    private readonly IRedisQueueService _redisQueueMock;
    private readonly IServiceProvider _serviceProviderMock;
    private readonly IServiceScopeFactory _scopeFactoryMock;
    private readonly IServiceScope _scopeMock;
    private readonly IMediator _mediatorMock;
    private readonly ILogger<ListingsIngestionWorker> _loggerMock;
    private readonly ListingsIngestionWorker _worker;

    public ListingsIngestionWorkerTests()
    {
        _redisQueueMock = Substitute.For<IRedisQueueService>();
        _serviceProviderMock = Substitute.For<IServiceProvider>();
        _scopeFactoryMock = Substitute.For<IServiceScopeFactory>();
        _scopeMock = Substitute.For<IServiceScope>();
        _mediatorMock = Substitute.For<IMediator>();
        _loggerMock = Substitute.For<ILogger<ListingsIngestionWorker>>();

        _scopeFactoryMock.CreateScope().Returns(_scopeMock);
        _scopeMock.ServiceProvider.Returns(_serviceProviderMock);
        _serviceProviderMock.GetService(typeof(IServiceScopeFactory)).Returns(_scopeFactoryMock);
        _serviceProviderMock.GetService(typeof(IMediator)).Returns(_mediatorMock);

        _worker = new ListingsIngestionWorker(_redisQueueMock, _serviceProviderMock, _loggerMock);
    }

    [Fact]
    public async Task ProcessBatchAsync_WhenValidMessageDequeued_ShouldSendMediatorCommandAndAcknowledge()
    {
        // Arrange
        var messageId = "1700000000000-0";
        var items = new List<IngestListingItemDto>
        {
            new IngestListingItemDto("OLX", "123", "Dealer X", 60000m, 15000, "Honda", "Fit", "1.5 EX", 2018, "004123-4", 11)
        };
        var batchMessage = new RedisStreamBatchMessage(messageId, items);

        _redisQueueMock.DequeueListingBatchAsync(Arg.Any<string>(), Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<RedisStreamBatchMessage?>(batchMessage));

        _mediatorMock.Send(Arg.Any<IngestListingsCommand>(), Arg.Any<CancellationToken>())
            .Returns(new ValueTask<IngestListingsResultDto>(new IngestListingsResultDto(1, 1, 0)));

        // Act
        var processed = await _worker.ProcessNextBatchAsync(CancellationToken.None);

        // Assert
        processed.Should().BeTrue();
        await _mediatorMock.Received(1).Send(
            Arg.Is<IngestListingsCommand>(c => c.Listings.Count == 1),
            Arg.Any<CancellationToken>()
        );
        await _redisQueueMock.Received(1).AcknowledgeMessageAsync(messageId, Arg.Any<string>(), Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task ProcessBatchAsync_WhenNoMessageDequeued_ShouldReturnFalseWithoutProcessing()
    {
        // Arrange
        _redisQueueMock.DequeueListingBatchAsync(Arg.Any<string>(), Arg.Any<string>(), Arg.Any<CancellationToken>())
            .Returns(Task.FromResult<RedisStreamBatchMessage?>(null));

        // Act
        var processed = await _worker.ProcessNextBatchAsync(CancellationToken.None);

        // Assert
        processed.Should().BeFalse();
        await _mediatorMock.DidNotReceive().Send(Arg.Any<IngestListingsCommand>(), Arg.Any<CancellationToken>());
        await _redisQueueMock.DidNotReceive().AcknowledgeMessageAsync(Arg.Any<string>(), Arg.Any<string>(), Arg.Any<CancellationToken>());
    }
}
