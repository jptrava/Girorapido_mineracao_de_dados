using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using GiroRapido.Application.Common.Interfaces;

namespace GiroRapido.Application.Common.Services;

public class VehicleNormalizerService : IVehicleNormalizerService
{
    private static readonly Dictionary<string, (string Brand, string Code)> BrandMappings = new(StringComparer.OrdinalIgnoreCase)
    {
        { "VW - VOLKSWAGEN", ("VOLKSWAGEN", "VW") },
        { "VW/VOLKSWAGEN", ("VOLKSWAGEN", "VW") },
        { "VOLKSWAGEN", ("VOLKSWAGEN", "VW") },
        { "VW", ("VOLKSWAGEN", "VW") },

        { "GM - CHEVROLET", ("CHEVROLET", "GM") },
        { "GM/CHEVROLET", ("CHEVROLET", "GM") },
        { "CHEVROLET", ("CHEVROLET", "GM") },
        { "GM", ("CHEVROLET", "GM") },

        { "FIAT", ("FIAT", "FIAT") },
        { "HONDA", ("HONDA", "HONDA") },
        { "TOYOTA", ("TOYOTA", "TOYOTA") },
        { "HYUNDAI", ("HYUNDAI", "HYUNDAI") },
        { "JEEP", ("JEEP", "JEEP") },
        { "RENAULT", ("RENAULT", "RENAULT") },
        { "FORD", ("FORD", "FORD") },
        { "NISSAN", ("NISSAN", "NISSAN") },
        { "MERCEDES-BENZ", ("MERCEDES-BENZ", "MB") },
        { "MERCEDES", ("MERCEDES-BENZ", "MB") },
        { "MB", ("MERCEDES-BENZ", "MB") },
        { "BMW", ("BMW", "BMW") }
    };

    public NormalizedVehicleResult Normalize(string brand, string model, string? version = null)
    {
        var cleanRawBrand = (brand ?? "").Trim().ToUpperInvariant();
        var (normalizedBrand, brandCode) = ResolveBrand(cleanRawBrand);

        var normalizedModel = CleanModel(model, normalizedBrand, cleanRawBrand);
        var normalizedVersion = CleanVersion(version);

        var keyParts = new List<string> { brandCode, normalizedModel };
        if (!string.IsNullOrWhiteSpace(normalizedVersion))
        {
            keyParts.Add(normalizedVersion);
        }

        var unifiedKey = string.Join("_", keyParts)
            .Replace(" ", "_")
            .Replace("-", "_")
            .Replace(".", "_")
            .Replace("__", "_")
            .Trim('_');

        // Fix engine size underscore back to dot (e.g. 1_0 -> 1.0, 1_4 -> 1.4)
        unifiedKey = Regex.Replace(unifiedKey, @"\b(\d+)_(\d+)\b", "$1.$2");

        return new NormalizedVehicleResult(
            normalizedBrand,
            brandCode,
            normalizedModel,
            normalizedVersion,
            unifiedKey
        );
    }

    private static (string Brand, string Code) ResolveBrand(string rawBrand)
    {
        if (BrandMappings.TryGetValue(rawBrand, out var mapping))
        {
            return mapping;
        }

        // Default fallback if brand not in dictionary
        return (rawBrand, rawBrand);
    }

    private static string CleanModel(string rawModel, string normalizedBrand, string rawBrand)
    {
        if (string.IsNullOrWhiteSpace(rawModel))
            return string.Empty;

        var clean = rawModel.Trim().ToUpperInvariant();

        // Remove brand prefix if model string starts with brand name (e.g. "VOLKSWAGEN POLO" -> "POLO")
        if (clean.StartsWith(normalizedBrand + " ", StringComparison.OrdinalIgnoreCase))
        {
            clean = clean.Substring(normalizedBrand.Length + 1).Trim();
        }
        else if (clean.StartsWith(rawBrand + " ", StringComparison.OrdinalIgnoreCase))
        {
            clean = clean.Substring(rawBrand.Length + 1).Trim();
        }

        return clean;
    }

    private static string CleanVersion(string? rawVersion)
    {
        if (string.IsNullOrWhiteSpace(rawVersion))
            return string.Empty;

        var clean = rawVersion.Trim().ToUpperInvariant();

        // Remove parentheses noise e.g. "(AUT)", "(FLEX)"
        clean = Regex.Replace(clean, @"\((AUT|FLEX|MANUAL|FLEX 4P)\)", "", RegexOptions.IgnoreCase);

        // Remove trailing noise words e.g. "12V FLEX 4P MANUAL", "FLEX 5P"
        clean = Regex.Replace(clean, @"\b(12V|16V|FLEX|4P|5P|2P|MANUAL|AUTOMATICO|AUTOMÁTICA|AUT)\b", "", RegexOptions.IgnoreCase);

        // Normalize multiple spaces
        clean = Regex.Replace(clean, @"\s+", " ").Trim();

        return clean;
    }
}
