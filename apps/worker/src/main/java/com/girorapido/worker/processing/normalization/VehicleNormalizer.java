package com.girorapido.worker.processing.normalization;

import com.girorapido.worker.entity.VehicleModel;
import com.girorapido.worker.repository.VehicleModelRepository;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.text.Normalizer;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Normaliza o texto bruto de modelo de veículo (vindo do Scraper) para uma forma
 * canônica presente no catálogo de referência ({@code vehicle_models}).
 *
 * <h2>Pipeline de normalização</h2>
 * <ol>
 *   <li>Limpeza do texto bruto: lowercase → remoção de acentos → remoção de tokens
 *       de ruído (versões de motor, câmbio, combustível, trims, anos)</li>
 *   <li>Expansão de aliases de marca (ex: "vw" → "volkswagen")</li>
 *   <li>Match exato contra o catálogo limpo (fast path, O(n))</li>
 *   <li>Match fuzzy via score combinado: Levenshtein (40%) + Dice sobre tokens (60%)</li>
 *   <li>Se o melhor score não atingir {@code CONFIDENCE_THRESHOLD}, retorna
 *       {@link #UNCLASSIFIED}</li>
 * </ol>
 *
 * <h2>Por que score combinado e não só Levenshtein?</h2>
 * Levenshtein puro penaliza demais diferenças de comprimento. Por exemplo,
 * "volkswagen gol g6" vs "volkswagen gol": os tokens em comum ("volkswagen", "gol")
 * são fortes evidências de match, mas o Levenshtein sozinho daria um score marginal.
 * O coeficiente de Dice sobre tokens captura essa sobreposição independente do comprimento.
 *
 * <h2>Catálogo em memória</h2>
 * O catálogo é carregado do banco uma única vez no startup via {@link #loadCatalog()}.
 * Nenhuma query é feita durante a ingestão. Para atualizar o catálogo sem reiniciar o
 * serviço, implementar um endpoint admin que chame {@link #reloadCatalog()} (futuro).
 */
@Component
public class VehicleNormalizer {

    private static final Logger logger = LoggerFactory.getLogger(VehicleNormalizer.class);

    /** Valor retornado quando nenhum modelo do catálogo atinge o threshold de confiança. */
    public static final String UNCLASSIFIED = "NAO_CLASSIFICADO";

    /**
     * Score mínimo (0.0–1.0) para aceitar um match como válido.
     * Abaixo disso, o anúncio é classificado como {@link #UNCLASSIFIED}.
     */
    static final double CONFIDENCE_THRESHOLD = 0.80;

    /**
     * Aliases de marcas comuns no mercado BR.
     * Aplicados durante a limpeza, antes do matching.
     */
    private static final Map<String, String> BRAND_ALIASES = Map.of(
            "vw",     "volkswagen",
            "gm",     "chevrolet",
            "mb",     "mercedes benz",
            "mercedesbenz", "mercedes benz",
            "t-cross", "tcross",
            "t cross", "tcross"
    );

    /**
     * Tokens de ruído que não contribuem para identificar o modelo e devem ser removidos.
     *
     * <p>Categorias cobertas: combustível, transmissão, tipo de carroceria,
     * número de portas, versões/trims comuns, adjetivos de portal.
     */
    private static final Set<String> NOISE_TOKENS = Set.of(
            // Combustível
            "flex", "gnv", "gasolina", "etanol", "diesel", "hibrido", "eletrico",
            // Transmissão
            "manual", "automatico", "automatica", "cvt", "dsg",
            // Carroceria
            "sedan", "hatch", "suv", "pickup", "furgao", "coupe", "cabine",
            // Portas
            "2p", "3p", "4p", "5p",
            // Turbo/aspiração
            "turbo", "aspirado", "biturbo",
            // Trims Chevrolet
            "lt", "ltz", "ls", "premier", "advantage", "elite",
            // Trims Volkswagen
            "trend", "comfortline", "highline", "trendline", "sportline",
            // Trims Fiat
            "drive", "volcano", "opening", "precision", "impetus",
            // Trims Ford
            "titanium", "se", "sel", "st",
            // Trims Hyundai/Kia
            "hb", "smart", "comfort",
            // Trims Honda
            "exl", "touring", "sport",
            // Gerações VW Gol (ex: G6, G7)
            "g3", "g4", "g5", "g6", "g7",
            // Status do anúncio
            "novo", "usado", "seminovo", "revisado", "blindado", "oportuno",
            // Palavras genéricas
            "carro", "veiculo", "veículo", "completo", "extra"
    );

    private final VehicleModelRepository vehicleModelRepository;

    /** Cache em memória: lista de entradas limpas do catálogo. Imutável após o carregamento. */
    private volatile List<CatalogEntry> catalog = List.of();

    public VehicleNormalizer(VehicleModelRepository vehicleModelRepository) {
        this.vehicleModelRepository = vehicleModelRepository;
    }

    // ------------------------------------------------------------------ //
    //  Lifecycle                                                           //
    // ------------------------------------------------------------------ //

    @PostConstruct
    void loadCatalog() {
        List<VehicleModel> models = vehicleModelRepository.findAll();

        if (models.isEmpty()) {
            logger.warn("VehicleNormalizer: catálogo vazio — todos os anúncios serão marcados como '{}'."
                    + " Verifique se a migration V2 foi executada e o seed foi inserido.", UNCLASSIFIED);
            return;
        }

        this.catalog = models.stream()
                .map(m -> new CatalogEntry(m.getNormalized(), clean(m.getNormalized())))
                .toList();

        logger.info("VehicleNormalizer: catálogo carregado com {} modelos.", catalog.size());
    }

    /** Recarrega o catálogo do banco. Útil para atualizações sem restart (futuro endpoint admin). */
    public void reloadCatalog() {
        logger.info("VehicleNormalizer: recarregando catálogo...");
        loadCatalog();
    }

    // ------------------------------------------------------------------ //
    //  API pública                                                         //
    // ------------------------------------------------------------------ //

    /**
     * Normaliza um texto bruto de modelo para a forma canônica do catálogo.
     *
     * @param rawModel texto bruto recebido do Scraper (ex: {@code "gol 1.0 4p flex"})
     * @return forma canônica (ex: {@code "Volkswagen Gol"}) ou {@link #UNCLASSIFIED}
     */
    public String normalize(String rawModel) {
        if (rawModel == null || rawModel.isBlank()) {
            logger.warn("VehicleNormalizer: modelo nulo ou vazio recebido → '{}'", UNCLASSIFIED);
            return UNCLASSIFIED;
        }

        if (catalog.isEmpty()) {
            return UNCLASSIFIED;
        }

        String cleaned = clean(rawModel);

        if (cleaned.isBlank()) {
            logger.warn("VehicleNormalizer: modelo '{}' ficou vazio após limpeza → '{}'", rawModel, UNCLASSIFIED);
            return UNCLASSIFIED;
        }

        // Fase 1 — match exato (fast path, sem custo de fuzzy)
        for (CatalogEntry entry : catalog) {
            if (entry.cleaned().equals(cleaned)) {
                logger.debug("VehicleNormalizer: match exato '{}' → '{}'", rawModel, entry.normalized());
                return entry.normalized();
            }
        }

        // Fase 2 — match fuzzy com score combinado
        CatalogEntry best = null;
        double bestScore  = 0.0;

        for (CatalogEntry entry : catalog) {
            double score = combinedScore(cleaned, entry.cleaned());
            if (score > bestScore) {
                bestScore = score;
                best      = entry;
            }
        }

        if (best != null && bestScore >= CONFIDENCE_THRESHOLD) {
            logger.debug("VehicleNormalizer: match fuzzy '{}' → '{}' (score={:.3f})", rawModel, best.normalized(), bestScore);
            return best.normalized();
        }

        logger.warn("VehicleNormalizer: sem match para '{}' (melhor score={:.3f}) → '{}'",
                rawModel, bestScore, UNCLASSIFIED);
        return UNCLASSIFIED;
    }

    // ------------------------------------------------------------------ //
    //  Limpeza de texto                                                    //
    // ------------------------------------------------------------------ //

    /**
     * Normaliza um texto para comparação: lowercase, remove acentos, expande aliases
     * de marca, remove tokens de ruído e tokens puramente numéricos.
     *
     * <p>Visibilidade package-private para permitir testes unitários diretos.
     */
    String clean(String raw) {
        // 1. Lowercase
        String step = raw.toLowerCase(Locale.ROOT);

        // 2. Remover acentos (NFD + remover marcas diacríticas)
        step = Normalizer.normalize(step, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "");

        // 3. Substituir caracteres não-alfanuméricos por espaço (preserva separação de tokens)
        step = step.replaceAll("[^a-z0-9 ]", " ");

        // 4. Tokenizar
        List<String> tokens = new ArrayList<>(
                Arrays.stream(step.trim().split("\\s+"))
                        .filter(t -> !t.isBlank())
                        .toList()
        );

        // 5. Expandir aliases de marca (aplicar antes de remover noise tokens)
        for (int i = 0; i < tokens.size(); i++) {
            String alias = BRAND_ALIASES.get(tokens.get(i));
            if (alias != null) {
                // Substitui o alias por possivelmente múltiplos tokens (ex: "mercedes benz")
                String[] expanded = alias.split(" ");
                tokens.set(i, expanded[0]);
                for (int j = 1; j < expanded.length; j++) {
                    tokens.add(i + j, expanded[j]);
                }
            }
        }

        // 6. Remover tokens de ruído e tokens puramente numéricos (anos, cilindradas)
        return tokens.stream()
                .filter(t -> !NOISE_TOKENS.contains(t))
                .filter(t -> !t.matches("\\d+"))  // ex: "2018", "10" (de "1.0"), "0" (de "1.0")
                .collect(Collectors.joining(" "));
    }

    // ------------------------------------------------------------------ //
    //  Scoring                                                             //
    // ------------------------------------------------------------------ //

    /**
     * Score combinado entre dois textos já limpos.
     *
     * <ul>
     *   <li>40% Levenshtein — captura similaridade caractere a caractere</li>
     *   <li>60% Dice sobre tokens — captura sobreposição semântica de palavras</li>
     * </ul>
     *
     * <p>A ponderação favorece Dice porque nomes de modelos são curtos e a sobreposição
     * de tokens ("volkswagen" + "gol") é o sinal mais forte de identidade.
     */
    private double combinedScore(String cleanedInput, String cleanedCatalog) {
        double levenshtein = LevenshteinHelper.similarity(cleanedInput, cleanedCatalog);
        double dice        = diceTokenScore(cleanedInput, cleanedCatalog);
        return (levenshtein * 0.40) + (dice * 0.60);
    }

    /**
     * Coeficiente de Dice sobre conjuntos de tokens.
     * {@code 2 * |A ∩ B| / (|A| + |B|)}
     */
    private double diceTokenScore(String a, String b) {
        Set<String> tokensA = Set.of(a.split(" "));
        Set<String> tokensB = Set.of(b.split(" "));

        long intersection = tokensA.stream().filter(tokensB::contains).count();

        int denominator = tokensA.size() + tokensB.size();
        if (denominator == 0) return 0.0;

        return (2.0 * intersection) / denominator;
    }

    // ------------------------------------------------------------------ //
    //  Tipos internos                                                      //
    // ------------------------------------------------------------------ //

    /**
     * Entrada do catálogo em memória.
     *
     * @param normalized forma canônica para exibição (ex: {@code "Volkswagen Gol"})
     * @param cleaned    forma limpa para comparação  (ex: {@code "volkswagen gol"})
     */
    private record CatalogEntry(String normalized, String cleaned) {}
}
