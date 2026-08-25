using System;
using Mediator;

namespace GiroRapido.Application.DealerListings.Commands.RegisterDealerListing;

public record RegisterDealerListingCommand(
    string SourcePortal,
    string ExternalId,
    string DealerName,
    decimal Price,
    int Mileage,
    int RegionDDD,
    Guid VehicleModelId,
    string? City = null,
    string? Neighborhood = null,
    string State = "SP",
    string? ZipCode = null
) : ICommand<Guid>;
