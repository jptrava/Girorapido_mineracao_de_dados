using System.Collections.Generic;
using Mediator;

namespace GiroRapido.Application.VehicleModels.Queries.SearchVehicleModels;

public record SearchVehicleModelsQuery(
    string Brand,
    string Model,
    int? ModelYear = null,
    int Limit = 20
) : IQuery<IReadOnlyList<VehicleModelDto>>;
