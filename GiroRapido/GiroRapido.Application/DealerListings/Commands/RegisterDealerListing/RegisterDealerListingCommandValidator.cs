using FluentValidation;

namespace GiroRapido.Application.DealerListings.Commands.RegisterDealerListing;

public class RegisterDealerListingCommandValidator : AbstractValidator<RegisterDealerListingCommand>
{
    public RegisterDealerListingCommandValidator()
    {
        RuleFor(l => l.SourcePortal)
            .NotEmpty().WithMessage("O portal de origem é obrigatório.");

        RuleFor(l => l.ExternalId)
            .NotEmpty().WithMessage("O ID externo do anúncio é obrigatório.");

        RuleFor(l => l.Price)
            .GreaterThanOrEqualTo(0).WithMessage("O preço do anúncio não pode ser negativo.");

        RuleFor(l => l.Mileage)
            .GreaterThanOrEqualTo(0).WithMessage("A quilometragem não pode ser negativa.");

        RuleFor(l => l.RegionDDD)
            .InclusiveBetween(11, 99).WithMessage("DDD da região é inválido.");

        RuleFor(l => l.VehicleModelId)
            .NotEmpty().WithMessage("O ID do modelo de veículo é obrigatório.");
    }
}
