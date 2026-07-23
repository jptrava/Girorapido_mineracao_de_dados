using System;

namespace GiroRapido.Domain.Entities;

public class VehicleModel
{
    public Guid Id { get; private set; }
    public string Brand { get; private set; } = string.Empty;
    public string Model { get; private set; } = string.Empty;
    public string Version { get; private set; } = string.Empty;
    public int ModelYear { get; private set; }
    public string FipeCode { get; private set; } = string.Empty;
    public string? Category { get; private set; }
    public DateTime CreatedAt { get; private set; }

    private VehicleModel() { }

    public static VehicleModel Create(string brand, string model, string version, int modelYear, string fipeCode, string? category = null)
    {
        if (string.IsNullOrWhiteSpace(brand))
            throw new ArgumentException("Marca é obrigatória.", nameof(brand));

        if (string.IsNullOrWhiteSpace(model))
            throw new ArgumentException("Modelo é obrigatório.", nameof(model));

        if (modelYear < 1900 || modelYear > 2100)
            throw new ArgumentOutOfRangeException(nameof(modelYear), "Ano do modelo é inválido.");

        return new VehicleModel
        {
            Id = Guid.NewGuid(),
            Brand = brand.Trim(),
            Model = model.Trim(),
            Version = version?.Trim() ?? string.Empty,
            ModelYear = modelYear,
            FipeCode = fipeCode?.Trim() ?? string.Empty,
            Category = category?.Trim(),
            CreatedAt = DateTime.UtcNow
        };
    }
}
