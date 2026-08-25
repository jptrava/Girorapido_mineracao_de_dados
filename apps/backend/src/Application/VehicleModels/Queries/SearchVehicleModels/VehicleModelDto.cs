using System;

namespace GiroRapido.Application.VehicleModels.Queries.SearchVehicleModels;

public record VehicleModelDto(
    Guid Id,
    string Brand,
    string Model,
    string Version,
    int ModelYear,
    string FipeCode,
    string? Category
);
