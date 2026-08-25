using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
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
        { "MERCEDES BENZ", ("MERCEDES-BENZ", "MB") },
        { "MERCEDES", ("MERCEDES-BENZ", "MB") },
        { "MB", ("MERCEDES-BENZ", "MB") },
        { "BMW", ("BMW", "BMW") },
        { "CITROËN", ("CITROËN", "CITROËN") },
        { "CITROEN", ("CITROËN", "CITROËN") },
        { "PEUGEOT", ("PEUGEOT", "PEUGEOT") },
        { "MITSUBISHI", ("MITSUBISHI", "MITSUBISHI") },
        { "MMC", ("MITSUBISHI", "MITSUBISHI") },
        { "MITSUBISHI MOTORS", ("MITSUBISHI", "MITSUBISHI") },
        { "KIA", ("KIA", "KIA") },
        { "KIA MOTORS", ("KIA", "KIA") },
        { "CAOA CHERY", ("CAOA CHERY", "CAOA CHERY") },
        { "CHERY", ("CAOA CHERY", "CAOA CHERY") },
        { "CAOA/CHERY", ("CAOA CHERY", "CAOA CHERY") },
        { "JAC", ("JAC", "JAC") },
        { "JAC MOTORS", ("JAC", "JAC") },
        { "AUDI", ("AUDI", "AUDI") },
        { "LAND ROVER", ("LAND ROVER", "LAND ROVER") },
        { "VOLVO", ("VOLVO", "VOLVO") },
        { "SUZUKI", ("SUZUKI", "SUZUKI") },
        { "RAM", ("RAM", "RAM") },
        { "SUBARU", ("SUBARU", "SUBARU") },
        { "BYD", ("BYD", "BYD") },
        { "GWM", ("GWM", "GWM") },
        { "GREAT WALL", ("GWM", "GWM") },
    };

    private static readonly Regex VersionNoiseRegex = new(
        @"\b(8V|12V|16V|24V|32V|FLEX|ALCOOL|GASOLINA|DIESEL|GNV|ETANOL|ELETRICO|HIBRIDO|2P|3P|4P|5P|MANUAL|AUTOMATICO|AUTOMATICA|AUT|AT|MT|CVT|TIPTRONIC|S[\s\-]?TRONIC|POWERSHIFT|AUTOMATIZADO|SEMI[\s\-]?AUTOMATICO|SEMIAUTOMATICO)\b",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private static readonly Regex ParenthesesNoiseRegex = new(
        @"\([^)]*\b(AUT|FLEX|MANUAL|AUTOMATICO|AUTOMATICA|CVT|AT|MT)\b[^)]*\)",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    private static readonly Regex EngineDisplacementRegex = new(
        @"\b\d+\.\d\b",
        RegexOptions.Compiled);

    public NormalizedVehicleResult Normalize(string brand, string model, string? version = null)
    {
        var cleanRawBrand = (brand ?? "").Trim().ToUpperInvariant();
        var (normalizedBrand, brandCode) = ResolveBrand(cleanRawBrand);

        var normalizedModel = CleanModel(model, normalizedBrand, cleanRawBrand, ref version);
        var normalizedVersion = CleanVersion(version);

        var keyParts = new List<string> { brandCode, normalizedModel };
        if (!string.IsNullOrWhiteSpace(normalizedVersion))
        {
            keyParts.Add(normalizedVersion);
        }

        var keyWithPreservedDots = Regex.Replace(string.Join("_", keyParts), @"(?<=\d)\.(?=\d)", "__DECIMAL_DOT__");

        var unifiedKey = keyWithPreservedDots
            .Replace(" ", "_")
            .Replace("-", "_")
            .Replace(".", "_")
            .Replace("__DECIMAL_DOT__", ".")
            .Trim('_');

        unifiedKey = Regex.Replace(unifiedKey, @"_{2,}", "_");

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

        foreach (var kvp in BrandMappings.OrderByDescending(k => k.Key.Length))
        {
            if (rawBrand.Contains(kvp.Key, StringComparison.OrdinalIgnoreCase))
            {
                return kvp.Value;
            }
        }

        var bestMatch = BrandMappings
            .Where(kvp => kvp.Key.Length >= 3)
            .Select(kvp => (kvp.Key, kvp.Value, Distance: LevenshteinHelper.Calculate(rawBrand, kvp.Key.ToUpperInvariant())))
            .Where(x => x.Distance <= 2)
            .OrderBy(x => x.Distance)
            .ThenByDescending(x => x.Key.Length)
            .FirstOrDefault();

        if (bestMatch.Key != null)
        {
            return bestMatch.Value;
        }

        return (rawBrand, rawBrand);
    }

    private static string CleanModel(string rawModel, string normalizedBrand, string rawBrand, ref string? version)
    {
        if (string.IsNullOrWhiteSpace(rawModel))
            return string.Empty;

        var clean = rawModel.Trim().ToUpperInvariant();

        if (clean.StartsWith(normalizedBrand + " ", StringComparison.OrdinalIgnoreCase))
        {
            clean = clean.Substring(normalizedBrand.Length + 1).Trim();
        }
        else if (clean.StartsWith(rawBrand + " ", StringComparison.OrdinalIgnoreCase))
        {
            clean = clean.Substring(rawBrand.Length + 1).Trim();
        }

        if (string.IsNullOrWhiteSpace(version) || version.Trim().Length < 3)
        {
            var engineMatch = EngineDisplacementRegex.Match(clean);
            if (engineMatch.Success && engineMatch.Index > 0)
            {
                var modelName = clean.Substring(0, engineMatch.Index).Trim();
                var versionSuffix = clean.Substring(engineMatch.Index).Trim();

                if (!string.IsNullOrWhiteSpace(modelName))
                {
                    clean = modelName;
                    version = versionSuffix;
                }
            }
        }

        return clean;
    }

    private static string CleanVersion(string? rawVersion)
    {
        if (string.IsNullOrWhiteSpace(rawVersion))
            return string.Empty;

        var clean = rawVersion.Trim().ToUpperInvariant();
        clean = RemoveDiacritics(clean);
        clean = ParenthesesNoiseRegex.Replace(clean, "");
        clean = VersionNoiseRegex.Replace(clean, "");
        clean = Regex.Replace(clean, @"\s+", " ").Trim();

        return clean;
    }

    private static string RemoveDiacritics(string text)
    {
        var normalized = text.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(normalized.Length);

        foreach (var c in normalized)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
            {
                sb.Append(c);
            }
        }

        return sb.ToString().Normalize(NormalizationForm.FormC);
    }
}
