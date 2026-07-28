namespace GiroRapido.Application.Common.Interfaces;

public interface IVehicleNormalizerService
{
    NormalizedVehicleResult Normalize(string brand, string model, string? version = null);
}

public record NormalizedVehicleResult(
    string NormalizedBrand,
    string BrandCode,
    string NormalizedModel,
    string NormalizedVersion,
    string UnifiedKey
);
