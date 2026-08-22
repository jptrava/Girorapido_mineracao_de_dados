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
        // Volkswagen
        { "VW - VOLKSWAGEN", ("VOLKSWAGEN", "VW") },
        { "VW/VOLKSWAGEN", ("VOLKSWAGEN", "VW") },
        { "VOLKSWAGEN", ("VOLKSWAGEN", "VW") },
        { "VW", ("VOLKSWAGEN", "VW") },

        // Chevrolet
        { "GM - CHEVROLET", ("CHEVROLET", "GM") },
        { "GM/CHEVROLET", ("CHEVROLET", "GM") },
        { "CHEVROLET", ("CHEVROLET", "GM") },
        { "GM", ("CHEVROLET", "GM") },

        // Fiat
        { "FIAT", ("FIAT", "FIAT") },

        // Honda
        { "HONDA", ("HONDA", "HONDA") },

        // Toyota
        { "TOYOTA", ("TOYOTA", "TOYOTA") },

        // Hyundai
        { "HYUNDAI", ("HYUNDAI", "HYUNDAI") },

        // Jeep
        { "JEEP", ("JEEP", "JEEP") },

        // Renault
        { "RENAULT", ("RENAULT", "RENAULT") },

        // Ford
        { "FORD", ("FORD", "FORD") },

        // Nissan
        { "NISSAN", ("NISSAN", "NISSAN") },

        // Mercedes-Benz
        { "MERCEDES-BENZ", ("MERCEDES-BENZ", "MB") },
        { "MERCEDES BENZ", ("MERCEDES-BENZ", "MB") },
        { "MERCEDES", ("MERCEDES-BENZ", "MB") },
        { "MB", ("MERCEDES-BENZ", "MB") },

        // BMW
        { "BMW", ("BMW", "BMW") },

        // Citroën
        { "CITROËN", ("CITROËN", "CITROËN") },
        { "CITROEN", ("CITROËN", "CITROËN") },

        // Peugeot
        { "PEUGEOT", ("PEUGEOT", "PEUGEOT") },

        // Mitsubishi
        { "MITSUBISHI", ("MITSUBISHI", "MITSUBISHI") },
        { "MMC", ("MITSUBISHI", "MITSUBISHI") },
        { "MITSUBISHI MOTORS", ("MITSUBISHI", "MITSUBISHI") },

        // Kia
        { "KIA", ("KIA", "KIA") },
        { "KIA MOTORS", ("KIA", "KIA") },

        // Caoa Chery
        { "CAOA CHERY", ("CAOA CHERY", "CAOA CHERY") },
        { "CHERY", ("CAOA CHERY", "CAOA CHERY") },
        { "CAOA/CHERY", ("CAOA CHERY", "CAOA CHERY") },

        // JAC
        { "JAC", ("JAC", "JAC") },
        { "JAC MOTORS", ("JAC", "JAC") },

        // Audi
        { "AUDI", ("AUDI", "AUDI") },

        // Land Rover
        { "LAND ROVER", ("LAND ROVER", "LAND ROVER") },

        // Volvo
        { "VOLVO", ("VOLVO", "VOLVO") },

        // Suzuki
        { "SUZUKI", ("SUZUKI", "SUZUKI") },

        // RAM
        { "RAM", ("RAM", "RAM") },

        // Subaru
        { "SUBARU", ("SUBARU", "SUBARU") },

        // BYD
        { "BYD", ("BYD", "BYD") },

        // GWM
        { "GWM", ("GWM", "GWM") },
        { "GREAT WALL", ("GWM", "GWM") },
    };

    /// <summary>
    /// Regex que identifica palavras-ruído em versões de veículos.
    /// Inclui: voltagens (8V, 12V, 16V, 24V, 32V), combustíveis (FLEX, ÁLCOOL, ALCOOL,
    /// GASOLINA, DIESEL, GNV, ETANOL, ELÉTRICO, ELETRICO, HÍBRIDO, HIBRIDO),
    /// número de portas (2P, 3P, 4P, 5P), tipos de câmbio (MANUAL, AUTOMATICO, 
    /// AUTOMÁTICA, AUT, AT, MT, CVT, TIPTRONIC, S-TRONIC, POWERSHIFT, AUTOMATIZADO,
    /// SEMI-AUTOMATICO, SEMIAUTOMATICO, S TRONIC).
    /// </summary>
    private static readonly Regex VersionNoiseRegex = new(
        @"\b(8V|12V|16V|24V|32V|FLEX|ALCOOL|GASOLINA|DIESEL|GNV|ETANOL|ELETRICO|HIBRIDO|2P|3P|4P|5P|MANUAL|AUTOMATICO|AUTOMATICA|AUT|AT|MT|CVT|TIPTRONIC|S[\s\-]?TRONIC|POWERSHIFT|AUTOMATIZADO|SEMI[\s\-]?AUTOMATICO|SEMIAUTOMATICO)\b",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>
    /// Regex que identifica blocos entre parênteses contendo ruído.
    /// Ex: "(AUT)", "(FLEX)", "(MANUAL)", "(FLEX 4P)".
    /// </summary>
    private static readonly Regex ParenthesesNoiseRegex = new(
        @"\([^)]*\b(AUT|FLEX|MANUAL|AUTOMATICO|AUTOMATICA|CVT|AT|MT)\b[^)]*\)",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    /// <summary>
    /// Regex para detectar padrão de motorização no campo de modelo.
    /// Identifica números como "1.0", "1.4", "2.0" que indicam que a versão
    /// foi concatenada junto ao nome do modelo (comum na OLX).
    /// </summary>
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

        // Preserve decimal numbers (e.g., 1.0, 1.4) by temporarily replacing their dots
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
        // Nível 1: Match exato (rápido)
        if (BrandMappings.TryGetValue(rawBrand, out var mapping))
        {
            return mapping;
        }

        // Nível 2: Contains match — procura se alguma chave do dicionário está contida na string bruta
        // Ordena por tamanho decrescente para priorizar matches mais específicos
        // (ex: "VW - VOLKSWAGEN" antes de "VW")
        foreach (var kvp in BrandMappings.OrderByDescending(k => k.Key.Length))
        {
            if (rawBrand.Contains(kvp.Key, StringComparison.OrdinalIgnoreCase))
            {
                return kvp.Value;
            }
        }

        // Nível 3: Levenshtein — tolerância de até 2 caracteres para typos
        // Só compara com chaves de tamanho mínimo 3 para evitar falsos positivos em marcas curtas
        var bestMatch = BrandMappings
            .Where(kvp => kvp.Key.Length >= 3)
            .Select(kvp => (kvp.Key, kvp.Value, Distance: LevenshteinHelper.Calculate(rawBrand, kvp.Key.ToUpperInvariant())))
            .Where(x => x.Distance <= 2)
            .OrderBy(x => x.Distance)
            .ThenByDescending(x => x.Key.Length) // Prefere o match mais longo em caso de empate
            .FirstOrDefault();

        if (bestMatch.Key != null)
        {
            return bestMatch.Value;
        }

        // Fallback: marca desconhecida — usa o que veio
        return (rawBrand, rawBrand);
    }

    private static string CleanModel(string rawModel, string normalizedBrand, string rawBrand, ref string? version)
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

        // Split inteligente: se o campo "version" está vazio ou muito curto e o campo "model"
        // contém um padrão de motorização (ex: "ARGO 1.0 DRIVE FLEX 4P"), separa o nome
        // comercial do modelo do restante que é informação de versão.
        if (string.IsNullOrWhiteSpace(version) || version.Trim().Length < 3)
        {
            var engineMatch = EngineDisplacementRegex.Match(clean);
            if (engineMatch.Success && engineMatch.Index > 0)
            {
                // Tudo antes da motorização é o nome do modelo
                var modelName = clean.Substring(0, engineMatch.Index).Trim();
                // Tudo a partir da motorização vira versão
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

        // Normalizar acentos para tratar ÁLCOOL/ALCOOL, AUTOMÁTICA/AUTOMATICA etc.
        clean = RemoveDiacritics(clean);

        // Remove parentheses noise e.g. "(AUT)", "(FLEX)", "(MANUAL)"
        clean = ParenthesesNoiseRegex.Replace(clean, "");

        // Remove trailing noise words e.g. "12V FLEX 4P MANUAL", "8V ÁLCOOL 2P"
        clean = VersionNoiseRegex.Replace(clean, "");

        // Normalize multiple spaces
        clean = Regex.Replace(clean, @"\s+", " ").Trim();

        return clean;
    }

    /// <summary>
    /// Remove acentos e diacríticos de uma string.
    /// Ex: "ÁLCOOL" → "ALCOOL", "AUTOMÁTICA" → "AUTOMATICA", "CITROËN" → "CITROEN".
    /// </summary>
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
