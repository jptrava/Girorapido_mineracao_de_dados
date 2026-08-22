using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;
using Microsoft.Extensions.Logging;

namespace GiroRapido.Application.DealerListings.Commands.DetectRemovedListings;

public class DetectRemovedListingsCommandHandler : ICommandHandler<DetectRemovedListingsCommand, DetectRemovedListingsResultDto>
{
    private readonly IDealerListingRepository _dealerListingRepository;
    private readonly ILogger<DetectRemovedListingsCommandHandler> _logger;

    public DetectRemovedListingsCommandHandler(
        IDealerListingRepository dealerListingRepository,
        ILogger<DetectRemovedListingsCommandHandler> logger)
    {
        _dealerListingRepository = dealerListingRepository;
        _logger = logger;
    }

    public async ValueTask<DetectRemovedListingsResultDto> Handle(DetectRemovedListingsCommand command, CancellationToken cancellationToken)
    {
        var thresholdHours = Math.Clamp(command.InactiveThresholdHours, 1, 720); // Entre 1h e 30 dias
        var cutoffDate = DateTime.UtcNow.AddHours(-thresholdHours);

        _logger.LogInformation(
            "[RemovalDetector] Iniciando checagem de anúncios inativos (não vistos desde {CutoffDate:yyyy-MM-dd HH:mm:ss} UTC, threshold: {Hours}h)",
            cutoffDate,
            thresholdHours);

        var inactiveListings = await _dealerListingRepository.GetInactiveActiveListingsAsync(cutoffDate, cancellationToken);
        int markedAsSoldCount = 0;
        int ghostCount = 0;

        foreach (var listing in inactiveListings)
        {
            var inactiveDays = (DateTime.UtcNow - listing.LastSeenAt).TotalDays;

            if (inactiveDays > 60)
            {
                // Anúncios esquecidos por mais de 60 dias sem alteração
                ghostCount++;
            }
            else
            {
                // Anúncio deixou de ser visto na janela normal -> Marcado como vendido
                listing.MarkAsSold(listing.LastSeenAt);
                await _dealerListingRepository.UpdateAsync(listing, cancellationToken);
                markedAsSoldCount++;
            }
        }

        _logger.LogInformation(
            "[RemovalDetector] Checagem finalizada. Checados: {Total}, Marcados como Vendidos: {Sold}, Fantasmas (>60d): {Ghosts}",
            inactiveListings.Count,
            markedAsSoldCount,
            ghostCount);

        return new DetectRemovedListingsResultDto(inactiveListings.Count, markedAsSoldCount, ghostCount);
    }
}
