using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Ingestion.Commands.IngestListings;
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
}
