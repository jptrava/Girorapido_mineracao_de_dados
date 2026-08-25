using FluentValidation;

namespace GiroRapido.Application.Ingestion.Commands.IngestListings;

public class IngestListingsCommandValidator : AbstractValidator<IngestListingsCommand>
{
    public IngestListingsCommandValidator()
    {
        RuleFor(c => c.Listings)
            .NotNull().WithMessage("O lote de anúncios não pode ser nulo.")
            .NotEmpty().WithMessage("O lote de anúncios deve conter ao menos um item.")
            .Must(l => l.Count <= 1000).WithMessage("O lote de anúncios não pode exceder 1.000 itens por rajada.");

        RuleForEach(c => c.Listings).SetValidator(new IngestListingItemDtoValidator());
    }
}

public class IngestListingItemDtoValidator : AbstractValidator<IngestListingItemDto>
{
    public IngestListingItemDtoValidator()
    {
        RuleFor(i => i.SourcePortal)
            .NotEmpty().WithMessage("O portal de origem é obrigatório.");

        RuleFor(i => i.ExternalId)
            .NotEmpty().WithMessage("O ID externo do anúncio é obrigatório.");

        RuleFor(i => i.Brand)
            .NotEmpty().WithMessage("A marca do veículo é obrigatória.");

        RuleFor(i => i.Model)
            .NotEmpty().WithMessage("O modelo do veículo é obrigatório.");

        RuleFor(i => i.Price)
            .GreaterThanOrEqualTo(0).WithMessage("O preço não pode ser negativo.");

        RuleFor(i => i.Mileage)
            .GreaterThanOrEqualTo(0).WithMessage("A quilometragem não pode ser negativa.");

        RuleFor(i => i.RegionDDD)
            .InclusiveBetween(11, 99).WithMessage("DDD da região é inválido.");
    }
}
