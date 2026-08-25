using GiroRapido.Application.Ingestion.Commands.IngestListings;
using GiroRapido.Application.Ingestion.Commands.UpdateListingsStatus;
using GiroRapido.Application.Ingestion.Queries.GetActiveListings;
using Mediator;
using Microsoft.AspNetCore.Mvc;

using GiroRapido.Api.Attributes;

namespace GiroRapido.Api.Controllers;

[ApiController]
[ApiKey]
[Route("api/v1/ingest")]
public class IngestionController : ControllerBase
{
    private readonly IMediator _mediator;

    public IngestionController(IMediator mediator)
    {
        _mediator = mediator;
    }

    /// <summary>
    /// Recebe rajadas de anúncios coletados pelos scrapers/n8n.
    /// </summary>
    [HttpPost("listings")]
    public async Task<IActionResult> IngestListings(
        [FromBody] IngestListingsCommand command,
        CancellationToken cancellationToken)
    {
        if (command == null || command.Listings == null || command.Listings.Count == 0)
        {
            return BadRequest("O lote de anúncios não pode ser vazio.");
        }

        var result = await _mediator.Send(command, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Retorna a lista de anúncios ativos para validação de status (prova de vida) no Apify/n8n.
    /// </summary>
    [HttpGet("active-listings")]
    public async Task<IActionResult> GetActiveListings(
        [FromQuery] int regionDDD = 11,
        [FromQuery] string? sourcePortal = null,
        [FromQuery] int limit = 2000,
        CancellationToken cancellationToken = default)
    {
        if (regionDDD < 11 || regionDDD > 99)
        {
            return BadRequest("DDD da região é inválido.");
        }

        var query = new GetActiveListingsQuery(regionDDD, sourcePortal, limit);
        var result = await _mediator.Send(query, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Recebe o resultado da verificação de status (200 OK vs 404) e atualiza os anúncios (baixa de vendas).
    /// </summary>
    [HttpPost("status-updates")]
    public async Task<IActionResult> UpdateListingsStatus(
        [FromBody] UpdateListingsStatusCommand command,
        CancellationToken cancellationToken)
    {
        if (command == null || command.Updates == null || command.Updates.Count == 0)
        {
            return BadRequest("O lote de atualizações de status não pode ser vazio.");
        }

        var result = await _mediator.Send(command, cancellationToken);
        return Ok(result);
    }
}
