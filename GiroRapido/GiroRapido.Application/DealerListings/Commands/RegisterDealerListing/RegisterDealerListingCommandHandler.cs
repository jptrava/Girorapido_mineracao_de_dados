using System;
using System.Threading;
using System.Threading.Tasks;
using GiroRapido.Application.Common.Interfaces;
using GiroRapido.Domain.Entities;
using Mediator;

namespace GiroRapido.Application.DealerListings.Commands.RegisterDealerListing;

public class RegisterDealerListingCommandHandler : ICommandHandler<RegisterDealerListingCommand, Guid>
{
    private readonly IDealerListingRepository _dealerListingRepository;

    public RegisterDealerListingCommandHandler(IDealerListingRepository dealerListingRepository)
    {
        _dealerListingRepository = dealerListingRepository;
    }

    public async ValueTask<Guid> Handle(RegisterDealerListingCommand command, CancellationToken cancellationToken)
    {
        var listing = DealerListing.Create(
            sourcePortal: command.SourcePortal,
            externalId: command.ExternalId,
            dealerName: command.DealerName,
            price: command.Price,
            mileage: command.Mileage,
            regionDDD: command.RegionDDD,
            vehicleModelId: command.VehicleModelId,
            city: command.City,
            neighborhood: command.Neighborhood,
            state: command.State,
            zipCode: command.ZipCode
        );

        await _dealerListingRepository.AddAsync(listing, cancellationToken);

        return listing.Id;
    }
}
