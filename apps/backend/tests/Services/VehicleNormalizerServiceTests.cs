using FluentAssertions;
using GiroRapido.Application.Common.Services;
using Xunit;

namespace GiroRapido.UnitTests.Services;

public class VehicleNormalizerServiceTests
{
    private readonly VehicleNormalizerService _normalizer;

    public VehicleNormalizerServiceTests()
    {
        _normalizer = new VehicleNormalizerService();
    }

    // ──────────────────────────────────────────────────────────
    // Testes existentes (garantir que não quebram)
    // ──────────────────────────────────────────────────────────

    [Theory]
    [InlineData("VW - VOLKSWAGEN", "POLO", "1.0 MPI 12V FLEX 4P MANUAL", "VOLKSWAGEN", "VW", "POLO", "1.0 MPI", "VW_POLO_1.0_MPI")]
    [InlineData("VW/VOLKSWAGEN", "VOLKSWAGEN POLO", "1.0 MPI", "VOLKSWAGEN", "VW", "POLO", "1.0 MPI", "VW_POLO_1.0_MPI")]
    [InlineData("GM - CHEVROLET", "TRACKER", "Premier 1.4 Turbo (Aut) (Flex)", "CHEVROLET", "GM", "TRACKER", "PREMIER 1.4 TURBO", "GM_TRACKER_PREMIER_1.4_TURBO")]
    [InlineData("FIAT", "ARGO", "1.0 DRIVE FLEX 5P", "FIAT", "FIAT", "ARGO", "1.0 DRIVE", "FIAT_ARGO_1.0_DRIVE")]
    [InlineData("HYUNDAI", "HB20", "1.0 COMFORT", "HYUNDAI", "HYUNDAI", "HB20", "1.0 COMFORT", "HYUNDAI_HB20_1.0_COMFORT")]
    public void Normalize_ShouldSanitizeBrandModelVersionAndGenerateUnifiedKey(
        string rawBrand,
        string rawModel,
        string rawVersion,
        string expectedBrand,
        string expectedBrandCode,
        string expectedModel,
        string expectedVersion,
        string expectedUnifiedKey)
    {
        // Act
        var result = _normalizer.Normalize(rawBrand, rawModel, rawVersion);

        // Assert
        result.NormalizedBrand.Should().Be(expectedBrand);
        result.BrandCode.Should().Be(expectedBrandCode);
        result.NormalizedModel.Should().Be(expectedModel);
        result.NormalizedVersion.Should().Be(expectedVersion);
        result.UnifiedKey.Should().Be(expectedUnifiedKey);
    }

    [Fact]
    public void Normalize_WithNullVersion_ShouldHandleNullGracefully()
    {
        // Act
        var result = _normalizer.Normalize("Honda", "Civic", null);

        // Assert
        result.NormalizedBrand.Should().Be("HONDA");
        result.BrandCode.Should().Be("HONDA");
        result.NormalizedModel.Should().Be("CIVIC");
        result.NormalizedVersion.Should().BeEmpty();
        result.UnifiedKey.Should().Be("HONDA_CIVIC");
    }

    // ──────────────────────────────────────────────────────────
    // Dados reais da Webmotors (enviados pelo usuário)
    // ──────────────────────────────────────────────────────────

    [Fact]
    public void Normalize_WebmotorsArgo_ShouldCleanVersionNoise()
    {
        // Arrange — dado real extraído do scraping da Webmotors
        // { "brand": "FIAT", "model": "ARGO", "version": "1.0 FIREFLY FLEX DRIVE MANUAL" }
        var result = _normalizer.Normalize("FIAT", "ARGO", "1.0 FIREFLY FLEX DRIVE MANUAL");

        // Assert
        result.NormalizedBrand.Should().Be("FIAT");
        result.BrandCode.Should().Be("FIAT");
        result.NormalizedModel.Should().Be("ARGO");
        result.NormalizedVersion.Should().Be("1.0 FIREFLY DRIVE");
        result.UnifiedKey.Should().Be("FIAT_ARGO_1.0_FIREFLY_DRIVE");
    }

    [Fact]
    public void Normalize_WebmotorsVoyage_ShouldCleanAccentsAndMultipleNoiseWords()
    {
        // Arrange — dado real extraído do scraping da Webmotors
        // { "brand": "VOLKSWAGEN", "model": "VOYAGE", "version": "1.6 CL 8V ÁLCOOL 2P MANUAL" }
        var result = _normalizer.Normalize("VOLKSWAGEN", "VOYAGE", "1.6 CL 8V ÁLCOOL 2P MANUAL");

        // Assert
        result.NormalizedBrand.Should().Be("VOLKSWAGEN");
        result.BrandCode.Should().Be("VW");
        result.NormalizedModel.Should().Be("VOYAGE");
        result.NormalizedVersion.Should().Be("1.6 CL");
        result.UnifiedKey.Should().Be("VW_VOYAGE_1.6_CL");
    }

    // ──────────────────────────────────────────────────────────
    // Fuzzy matching de marcas (Levenshtein)
    // ──────────────────────────────────────────────────────────

    [Theory]
    [InlineData("VOLKSVAGEN", "VOLKSWAGEN", "VW")]   // typo: falta o W
    [InlineData("CHEVROELT", "CHEVROLET", "GM")]     // typo: letras trocadas
    [InlineData("HHYUNDAI", "HYUNDAI", "HYUNDAI")]   // typo: H duplicado
    public void ResolveBrand_WithTypo_ShouldFuzzyMatchWithLevenshtein(
        string rawBrand, string expectedBrand, string expectedCode)
    {
        var result = _normalizer.Normalize(rawBrand, "TEST", "1.0");

        result.NormalizedBrand.Should().Be(expectedBrand);
        result.BrandCode.Should().Be(expectedCode);
    }

    [Theory]
    [InlineData("VW - VOLKSWAGEN TESTE", "VOLKSWAGEN", "VW")]   // Contains match
    [InlineData("GM - CHEVROLET S/A", "CHEVROLET", "GM")]       // Contains match
    public void ResolveBrand_WithExtraText_ShouldContainsMatch(
        string rawBrand, string expectedBrand, string expectedCode)
    {
        var result = _normalizer.Normalize(rawBrand, "TEST", "1.0");

        result.NormalizedBrand.Should().Be(expectedBrand);
        result.BrandCode.Should().Be(expectedCode);
    }

    // ──────────────────────────────────────────────────────────
    // Marcas novas no dicionário expandido
    // ──────────────────────────────────────────────────────────

    [Theory]
    [InlineData("CITROËN", "CITROËN", "CITROËN")]
    [InlineData("CITROEN", "CITROËN", "CITROËN")]
    [InlineData("PEUGEOT", "PEUGEOT", "PEUGEOT")]
    [InlineData("KIA", "KIA", "KIA")]
    [InlineData("KIA MOTORS", "KIA", "KIA")]
    [InlineData("CAOA CHERY", "CAOA CHERY", "CAOA CHERY")]
    [InlineData("CHERY", "CAOA CHERY", "CAOA CHERY")]
    [InlineData("BYD", "BYD", "BYD")]
    [InlineData("GWM", "GWM", "GWM")]
    public void ResolveBrand_NewBrands_ShouldMapCorrectly(
        string rawBrand, string expectedBrand, string expectedCode)
    {
        var result = _normalizer.Normalize(rawBrand, "TEST", null);

        result.NormalizedBrand.Should().Be(expectedBrand);
        result.BrandCode.Should().Be(expectedCode);
    }

    // ──────────────────────────────────────────────────────────
    // Marca desconhecida (fallback)
    // ──────────────────────────────────────────────────────────

    [Fact]
    public void ResolveBrand_UnknownBrand_ShouldFallbackToRaw()
    {
        var result = _normalizer.Normalize("TROLLER", "T4", "3.2 DIESEL");

        result.NormalizedBrand.Should().Be("TROLLER");
        result.BrandCode.Should().Be("TROLLER");
    }

    // ──────────────────────────────────────────────────────────
    // Split inteligente de modelo (OLX cenário)
    // ──────────────────────────────────────────────────────────

    [Fact]
    public void CleanModel_WhenVersionEmptyAndModelHasEngine_ShouldSplitModelAndVersion()
    {
        // OLX cenário: model = "ARGO 1.0 DRIVE FLEX 4P", version = ""
        var result = _normalizer.Normalize("FIAT", "ARGO 1.0 DRIVE FLEX 4P", "");

        result.NormalizedModel.Should().Be("ARGO");
        result.NormalizedVersion.Should().Be("1.0 DRIVE");
        result.UnifiedKey.Should().Be("FIAT_ARGO_1.0_DRIVE");
    }

    [Fact]
    public void CleanModel_WhenVersionPresent_ShouldNotSplitModel()
    {
        // Webmotors cenário: model e version já estão separados
        var result = _normalizer.Normalize("FIAT", "ARGO", "1.0 FIREFLY FLEX DRIVE MANUAL");

        result.NormalizedModel.Should().Be("ARGO");
        result.NormalizedVersion.Should().Be("1.0 FIREFLY DRIVE");
    }

    // ──────────────────────────────────────────────────────────
    // Limpeza de versão expandida
    // ──────────────────────────────────────────────────────────

    [Theory]
    [InlineData("1.0 FIREFLY FLEX DRIVE MANUAL", "1.0 FIREFLY DRIVE")]
    [InlineData("1.6 CL 8V ÁLCOOL 2P MANUAL", "1.6 CL")]
    [InlineData("1.4 TURBO FLEX CVT", "1.4 TURBO")]
    [InlineData("2.0 TSI GASOLINA 4P TIPTRONIC", "2.0 TSI")]
    [InlineData("1.0 12V FLEX 5P MANUAL", "1.0")]
    [InlineData("2.0 DIESEL 4P AUTOMATICO", "2.0")]
    [InlineData("1.0 MPI", "1.0 MPI")]
    public void CleanVersion_ShouldRemoveNoiseAndKeepEssentials(
        string rawVersion, string expectedVersion)
    {
        var result = _normalizer.Normalize("FIAT", "TEST", rawVersion);

        result.NormalizedVersion.Should().Be(expectedVersion);
    }
}
