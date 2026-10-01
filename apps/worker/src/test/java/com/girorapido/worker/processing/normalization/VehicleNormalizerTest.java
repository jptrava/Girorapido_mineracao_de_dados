package com.girorapido.worker.processing.normalization;

import com.girorapido.worker.entity.VehicleModel;
import com.girorapido.worker.repository.VehicleModelRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.Field;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;

/**
 * Testes unitários do {@link VehicleNormalizer}.
 *
 * <p>O repositório é mockado com um catálogo mínimo representativo do mercado BR.
 * Nenhum banco ou Spring context é necessário.
 */
@ExtendWith(MockitoExtension.class)
@DisplayName("VehicleNormalizer — unitário")
class VehicleNormalizerTest {

    @Mock
    private VehicleModelRepository vehicleModelRepository;

    private VehicleNormalizer normalizer;

    /** Catálogo mínimo suficiente para cobrir os casos de teste. */
    private static final List<VehicleModel> CATALOG = List.of(
            model("Volkswagen", "Gol"),
            model("Volkswagen", "Polo"),
            model("Volkswagen", "T-Cross"),
            model("Chevrolet", "Onix"),
            model("Chevrolet", "Onix Plus"),
            model("Chevrolet", "S10"),
            model("Fiat", "Argo"),
            model("Fiat", "Strada"),
            model("Hyundai", "HB20"),
            model("Hyundai", "HB20S"),
            model("Toyota", "Hilux"),
            model("Toyota", "Corolla"),
            model("Toyota", "Corolla Cross"),
            model("Honda", "Civic"),
            model("Peugeot", "208"),
            model("Peugeot", "2008"),
            model("Peugeot", "3008")
    );

    @BeforeEach
    void setUp() {
        when(vehicleModelRepository.findAll()).thenReturn(CATALOG);
        normalizer = new VehicleNormalizer(vehicleModelRepository);
        normalizer.loadCatalog();
    }

    // ------------------------------------------------------------------ //
    //  normalize() — casos do mercado real                                 //
    // ------------------------------------------------------------------ //

    @Nested
    @DisplayName("normalize(): variações reais de texto bruto → forma canônica")
    class RealWorldVariations {

        @ParameterizedTest(name = "''{0}'' → ''Volkswagen Gol''")
        @DisplayName("VW Gol em diversas variações")
        @ValueSource(strings = {
                "gol 1.0 4p flex",
                "VW Gol G6 Flex",
                "Volkswagen Gol Trend 2019",
                "gol g6 1.6 flex",
                "GOL 1.0 FLEX",
                "gol flex 4 portas"
        })
        void golVariations_normalizeToVolkswagenGol(String raw) {
            assertThat(normalizer.normalize(raw)).isEqualTo("Volkswagen Gol");
        }

        @ParameterizedTest(name = "''{0}'' → ''Chevrolet Onix''")
        @DisplayName("Onix em diversas variações")
        @ValueSource(strings = {
                "onix 1.0 turbo",
                "Chevrolet Onix LT",
                "GM Onix Premier",
                "ONIX PLUS LTZ",
                "onix hatch lt flex"
        })
        void onixVariations_normalizeToChevroletOnix(String raw) {
            assertThat(normalizer.normalize(raw)).isEqualTo("Chevrolet Onix");
        }

        @ParameterizedTest(name = "''{0}'' → ''Fiat Argo''")
        @DisplayName("Argo em diversas variações")
        @ValueSource(strings = {
                "argo drive 1.0",
                "Fiat Argo Drive Flex",
                "ARGO PRECISION 1.3"
        })
        void argoVariations_normalizeToFiatArgo(String raw) {
            assertThat(normalizer.normalize(raw)).isEqualTo("Fiat Argo");
        }

        @Test
        @DisplayName("'VW Polo GTS' deve normalizar para 'Volkswagen Polo'")
        void polo_withAlias_normalizes() {
            assertThat(normalizer.normalize("VW Polo GTS 2022")).isEqualTo("Volkswagen Polo");
        }

        @Test
        @DisplayName("'HB20 confort plus' deve normalizar para 'Hyundai HB20'")
        void hb20_withoutBrand_normalizes() {
            assertThat(normalizer.normalize("HB20 confort plus")).isEqualTo("Hyundai HB20");
        }

        @Test
        @DisplayName("'Hyundai HB20S comfort' deve normalizar para 'Hyundai HB20S' (não HB20)")
        void hb20s_normalizesCorrectly() {
            assertThat(normalizer.normalize("Hyundai HB20S comfort")).isEqualTo("Hyundai HB20S");
        }

        @Test
        @DisplayName("'Toyota Corolla Cross XRX' deve normalizar para 'Toyota Corolla Cross' (não Corolla)")
        void corollaCross_normalizesCorrectly() {
            assertThat(normalizer.normalize("Toyota Corolla Cross XRX")).isEqualTo("Toyota Corolla Cross");
        }

        @Test
        @DisplayName("'hilux cd srv diesel' deve normalizar para 'Toyota Hilux'")
        void hilux_normalizes() {
            assertThat(normalizer.normalize("hilux cd srv diesel")).isEqualTo("Toyota Hilux");
        }

        @Test
        @DisplayName("'civic touring 1.5 turbo cvt' deve normalizar para 'Honda Civic'")
        void civic_normalizes() {
            assertThat(normalizer.normalize("civic touring 1.5 turbo cvt")).isEqualTo("Honda Civic");
        }

        @Test
        @DisplayName("'Peugeot 208' deve normalizar para 'Peugeot 208' (não colapsar com 2008/3008)")
        void peugeot208_normalizesCorrectly() {
            assertThat(normalizer.normalize("Peugeot 208 Active")).isEqualTo("Peugeot 208");
        }

        @Test
        @DisplayName("'Peugeot 2008' deve normalizar para 'Peugeot 2008'")
        void peugeot2008_normalizesCorrectly() {
            assertThat(normalizer.normalize("Peugeot 2008 Griffe")).isEqualTo("Peugeot 2008");
        }

        @Test
        @DisplayName("'Peugeot 3008' deve normalizar para 'Peugeot 3008'")
        void peugeot3008_normalizesCorrectly() {
            assertThat(normalizer.normalize("Peugeot 3008 Griffe Pack")).isEqualTo("Peugeot 3008");
        }

        @Test
        @DisplayName("'Chevrolet Onix Plus LTZ' deve normalizar para 'Chevrolet Onix Plus' (não Onix)")
        void onixPlus_normalizesCorrectly() {
            assertThat(normalizer.normalize("Chevrolet Onix Plus LTZ Turbo")).isEqualTo("Chevrolet Onix Plus");
        }

        @Test
        @DisplayName("todos os modelos do catálogo normalizam para si mesmos")
        void allCatalogModels_normalizeToThemselves() {
            for (VehicleModel m : CATALOG) {
                assertThat(normalizer.normalize(m.getNormalized()))
                        .as("Modelo '%s' deveria normalizar para si mesmo", m.getNormalized())
                        .isEqualTo(m.getNormalized());
            }
        }
    }

    // ------------------------------------------------------------------ //
    //  normalize() — casos sem match                                       //
    // ------------------------------------------------------------------ //

    @Nested
    @DisplayName("normalize(): textos sem match devem retornar NAO_CLASSIFICADO")
    class NoMatchCases {

        @ParameterizedTest(name = "''{0}'' → NAO_CLASSIFICADO")
        @ValueSource(strings = {
                "zxptk modelo inexistente",
                "carro especial edicao limitada",
                "importado unico dono"
        })
        void unknownModel_returnsUnclassified(String raw) {
            assertThat(normalizer.normalize(raw)).isEqualTo(VehicleNormalizer.UNCLASSIFIED);
        }

        @Test
        @DisplayName("null retorna NAO_CLASSIFICADO")
        void nullInput_returnsUnclassified() {
            assertThat(normalizer.normalize(null)).isEqualTo(VehicleNormalizer.UNCLASSIFIED);
        }

        @ParameterizedTest(name = "string em branco ''{0}'' retorna NAO_CLASSIFICADO")
        @ValueSource(strings = {"", "   ", "\t"})
        void blankInput_returnsUnclassified(String raw) {
            assertThat(normalizer.normalize(raw)).isEqualTo(VehicleNormalizer.UNCLASSIFIED);
        }

        @Test
        @DisplayName("catálogo vazio: qualquer entrada retorna NAO_CLASSIFICADO")
        void emptyCatalog_alwaysUnclassified() {
            when(vehicleModelRepository.findAll()).thenReturn(List.of());
            VehicleNormalizer emptyNormalizer = new VehicleNormalizer(vehicleModelRepository);
            emptyNormalizer.loadCatalog();

            assertThat(emptyNormalizer.normalize("Volkswagen Gol")).isEqualTo(VehicleNormalizer.UNCLASSIFIED);
        }
    }

    // ------------------------------------------------------------------ //
    //  clean() — pipeline de limpeza                                       //
    // ------------------------------------------------------------------ //

    @Nested
    @DisplayName("clean(): pipeline de limpeza de texto")
    class CleanPipeline {

        @Test
        @DisplayName("remove acentos")
        void clean_removesAccents() {
            assertThat(normalizer.clean("ágil elétrico")).isEqualTo("agil eletrico");
        }

        @Test
        @DisplayName("converte para lowercase")
        void clean_lowercases() {
            assertThat(normalizer.clean("VOLKSWAGEN GOL")).isEqualTo("volkswagen gol");
        }

        @Test
        @DisplayName("expande alias 'vw' para 'volkswagen'")
        void clean_expandsBrandAlias() {
            assertThat(normalizer.clean("vw gol")).isEqualTo("volkswagen gol");
        }

        @Test
        @DisplayName("expande alias 'gm' para 'chevrolet'")
        void clean_expandsGmAlias() {
            assertThat(normalizer.clean("gm onix")).isEqualTo("chevrolet onix");
        }

        @Test
        @DisplayName("remove tokens de ruído: flex, gnv, 4p, turbo, lt, ltz")
        void clean_removesNoiseTokens() {
            String result = normalizer.clean("gol 1.0 4p flex turbo ltz");
            assertThat(result).doesNotContain("flex", "turbo", "ltz", "4p");
        }

        @Test
        @DisplayName("remove tokens puramente numéricos que são anos (4 dígitos)")
        void clean_removesYearTokens() {
            String result = normalizer.clean("gol 2019");
            assertThat(result).isEqualTo("gol");
        }

        @Test
        @DisplayName("remove cilindradas (1-2 dígitos, restos de '1.0')")
        void clean_removesDisplacementTokens() {
            // "1.0" → "1" e "0" após remoção de ponto → 1-2 dígitos → removidos
            String result = normalizer.clean("gol 1.0");
            assertThat(result).isEqualTo("gol");
        }

        @Test
        @DisplayName("preserva tokens numéricos que são nomes de modelo (208, 2008, 3008)")
        void clean_preservesModelNameNumbers() {
            assertThat(normalizer.clean("Peugeot 208")).isEqualTo("peugeot 208");
            assertThat(normalizer.clean("Peugeot 2008")).isEqualTo("peugeot 2008");
            assertThat(normalizer.clean("Peugeot 3008")).isEqualTo("peugeot 3008");
            assertThat(normalizer.clean("GWM ORA 03")).isEqualTo("gwm ora 03");
        }

        @Test
        @DisplayName("remove caracteres especiais")
        void clean_removesSpecialChars() {
            assertThat(normalizer.clean("onix/plus lt+")).isEqualTo("onix plus");
        }
    }

    // ------------------------------------------------------------------ //
    //  Helpers                                                             //
    // ------------------------------------------------------------------ //

    /**
     * Cria um {@link VehicleModel} de teste sem passar pelo construtor protegido,
     * usando reflection para injetar os campos diretamente.
     */
    private static VehicleModel model(String brand, String modelName) {
        try {
            VehicleModel vm = new VehicleModel() {};  // anônimo para escapar do construtor protegido

            Field brandField = VehicleModel.class.getDeclaredField("brand");
            brandField.setAccessible(true);
            brandField.set(vm, brand);

            Field modelField = VehicleModel.class.getDeclaredField("model");
            modelField.setAccessible(true);
            modelField.set(vm, modelName);

            Field normalizedField = VehicleModel.class.getDeclaredField("normalized");
            normalizedField.setAccessible(true);
            normalizedField.set(vm, brand + " " + modelName);

            return vm;
        } catch (Exception e) {
            throw new RuntimeException("Erro ao criar VehicleModel de teste", e);
        }
    }
}
