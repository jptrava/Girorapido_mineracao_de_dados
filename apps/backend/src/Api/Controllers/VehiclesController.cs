using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Api.Attributes;
using GiroRapido.Application.VehicleModels.Queries.SearchVehicleModels;
using Mediator;
using Microsoft.AspNetCore.Mvc;

namespace GiroRapido.Api.Controllers;

[ApiController]
[ApiKey]
[Route("api/v1/vehicles")]
public class VehiclesController : ControllerBase
{
    private readonly IMediator _mediator;

    public VehiclesController(IMediator mediator)
    {
        _mediator = mediator;
    }

    /// <summary>
    /// Realiza a busca reativa de modelos de veículos filtrando por Marca, Modelo e/ou Ano.
    /// </summary>
    [HttpGet("search")]
    public async Task<IActionResult> Search(
        [FromQuery] string brand,
        [FromQuery] string model,
        [FromQuery] int? modelYear = null,
        [FromQuery] int limit = 20,
        CancellationToken cancellationToken = default)
    {
        var query = new SearchVehicleModelsQuery(brand, model, modelYear, limit);
        var result = await _mediator.Send(query, cancellationToken);
        return Ok(result);
    }

}
