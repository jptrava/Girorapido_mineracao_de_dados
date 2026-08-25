using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Api.Attributes;
using GiroRapido.Application.GiroMetrics.Commands.RecalculateGiroMetrics;
using Mediator;
using Microsoft.AspNetCore.Mvc;

namespace GiroRapido.Api.Controllers;

[ApiController]
[ApiKey]
[Route("api/v1/admin")]
public class AdminController : ControllerBase
{
    private readonly IMediator _mediator;

    public AdminController(IMediator mediator)
    {
        _mediator = mediator;
    }

    /// <summary>
    /// Força o recálculo imediato do Score de Giro e persistência na tabela de métricas.
    /// </summary>
    [HttpPost("recalculate-metrics")]
    public async Task<IActionResult> RecalculateMetrics(
        [FromQuery] int? regionDDD = null,
        CancellationToken cancellationToken = default)
    {
        if (regionDDD.HasValue && (regionDDD.Value < 11 || regionDDD.Value > 99))
        {
            return BadRequest("DDD da região é inválido.");
        }

        var command = new RecalculateGiroMetricsCommand(regionDDD);
        var result = await _mediator.Send(command, cancellationToken);
        return Ok(result);
    }

    /// <summary>
    /// Executa a rotina de detecção de anúncios removidos/vendidos nos portais.
    /// </summary>
    [HttpPost("detect-removals")]
    public async Task<IActionResult> DetectRemovals(
        [FromQuery] int inactiveThresholdHours = 48,
        CancellationToken cancellationToken = default)
    {
        if (inactiveThresholdHours < 1 || inactiveThresholdHours > 720)
        {
            return BadRequest("O threshold de inatividade deve estar entre 1 e 720 horas.");
        }

        var command = new GiroRapido.Application.DealerListings.Commands.DetectRemovedListings.DetectRemovedListingsCommand(inactiveThresholdHours);
        var result = await _mediator.Send(command, cancellationToken);
        return Ok(result);
    }
}
