using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Api.Attributes;
using GiroRapido.Application.GiroMetrics.Queries.GetBuyListRecommendations;
using Mediator;
using Microsoft.AspNetCore.Mvc;

namespace GiroRapido.Api.Controllers;

[ApiController]
[ApiKey]
[Route("api/v1/buylist")]
public class BuyListController : ControllerBase
{
    private readonly IMediator _mediator;

    public BuyListController(IMediator mediator)
    {
        _mediator = mediator;
    }

    /// <summary>
    /// Retorna o ranking das melhores recomendações de compra (Buy List dos 20 mais quentes) por DDD.
    /// </summary>
    [HttpGet("recommendations")]
    public async Task<IActionResult> GetRecommendations(
        [FromQuery] int regionDDD = 11,
        [FromQuery] int limit = 20,
        [FromQuery] string? city = null,
        CancellationToken cancellationToken = default)
    {
        if (regionDDD < 11 || regionDDD > 99)
        {
            return BadRequest("DDD da região é inválido.");
        }

        var query = new GetBuyListRecommendationsQuery(regionDDD, limit, city);
        var result = await _mediator.Send(query, cancellationToken);
        return Ok(result);
    }
}
