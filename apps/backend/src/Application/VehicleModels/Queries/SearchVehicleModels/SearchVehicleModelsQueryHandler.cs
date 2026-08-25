using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using Mediator;

namespace GiroRapido.Application.VehicleModels.Queries.SearchVehicleModels;

public class SearchVehicleModelsQueryHandler : IQueryHandler<SearchVehicleModelsQuery, IReadOnlyList<VehicleModelDto>>
{
    private readonly IVehicleModelRepository _vehicleModelRepository;

    public SearchVehicleModelsQueryHandler(IVehicleModelRepository vehicleModelRepository)
    {
        _vehicleModelRepository = vehicleModelRepository;
    }

    public async ValueTask<IReadOnlyList<VehicleModelDto>> Handle(SearchVehicleModelsQuery query, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(query.Brand) && string.IsNullOrWhiteSpace(query.Model))
        {
            return Array.Empty<VehicleModelDto>();
        }

        var models = await _vehicleModelRepository.SearchAsync(query.Brand, query.Model, query.ModelYear, cancellationToken);
        var limit = Math.Clamp(query.Limit, 1, 100);

        return models
            .Take(limit)
            .Select(m => new VehicleModelDto(
                m.Id,
                m.Brand,
                m.Model,
                m.Version,
                m.ModelYear,
                m.FipeCode,
                m.Category
            ))
            .ToList();
    }
}
