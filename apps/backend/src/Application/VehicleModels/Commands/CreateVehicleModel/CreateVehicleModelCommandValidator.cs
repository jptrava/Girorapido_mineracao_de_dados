using FluentValidation;

namespace GiroRapido.Application.VehicleModels.Commands.CreateVehicleModel;

public class CreateVehicleModelCommandValidator : AbstractValidator<CreateVehicleModelCommand>
{
    public CreateVehicleModelCommandValidator()
    {
        RuleFor(v => v.Brand)
            .NotEmpty().WithMessage("A marca do veículo é obrigatória.");

        RuleFor(v => v.Model)
            .NotEmpty().WithMessage("O modelo do veículo é obrigatório.");

        RuleFor(v => v.ModelYear)
            .InclusiveBetween(1900, 2100).WithMessage("O ano do modelo deve estar entre 1900 e 2100.");
    }
}
