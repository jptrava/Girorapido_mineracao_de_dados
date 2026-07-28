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
}
