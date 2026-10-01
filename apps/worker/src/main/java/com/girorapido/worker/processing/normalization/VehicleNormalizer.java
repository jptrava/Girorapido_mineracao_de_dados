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
    private static final Map<String, String> BRAND_ALIASES = Map.ofEntries(
            Map.entry("vw",     "volkswagen"),
            Map.entry("gm",     "chevrolet"),
            Map.entry("mb",     "mercedes benz"),
            Map.entry("mercedesbenz", "mercedes benz"),
            Map.entry("mercedes",     "mercedes benz"),
            Map.entry("t-cross", "tcross"),
            Map.entry("t cross", "tcross")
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
            "manual", "automatico", "automatica", "cvt", "dsg", "xtronic",
            // Carroceria
            "sedan", "hatch", "suv", "pickup", "furgao", "coupe", "cabine",
            // Portas
            "2p", "3p", "4p", "5p",
            // Turbo/aspiração
            "turbo", "aspirado", "biturbo", "tsi", "16v", "8v",
            // Trims genéricos (que não são parte do nome do modelo)
            "lt", "ltz", "ls", "premier", "advantage", "elite",
            "trend", "comfortline", "highline", "trendline", "sportline",
            "drive", "volcano", "opening", "precision", "impetus",
            "titanium", "se", "sel", "st",
            "smart", "comfort", "confort",
            "exl", "touring", "sport",
            "gts", "gti", "griffe", "active", "pack",
            // Gerações VW Gol (ex: G6, G7)
            "g3", "g4", "g5", "g6", "g7",
            // Status do anúncio
            "novo", "usado", "seminovo", "revisado", "blindado", "oportuno",
            // Palavras genéricas
            "carro", "veiculo", "completo", "extra", "portas", "aut", "mec",
            // Parte de versão/motor que vem junto
            "cd", "srv", "srx", "xrx", "xre", "xrs", "dlx", "gls", "gl",
            "plus"
    );

    /**
     * Padrão para detectar tokens que são anos (4 dígitos, 1950-2099) ou cilindradas (1-2 dígitos).
     * Tokens numéricos que casam com nomes de modelo conhecidos (ex: 2008) são protegidos via {@link #MODEL_NUMBERS}.
     */
    private static final java.util.regex.Pattern YEAR_PATTERN =
            java.util.regex.Pattern.compile("^(19|20)\\d{2}$");
    private static final java.util.regex.Pattern DISPLACEMENT_PATTERN =
            java.util.regex.Pattern.compile("^\\d{1,2}$");

    /**
     * Tokens numéricos protegidos que correspondem a nomes de modelos de mercado
     * (não devem ser removidos como ano ou cilindrada).
     */
    private static final Set<String> MODEL_NUMBERS = Set.of("208", "2008", "3008", "5008", "03");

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
                .map(m -> new CatalogEntry(
                        m.getNormalized(),
                        clean(m.getNormalized()),
                        clean(m.getModel())
                ))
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

        // Fase 1 — match exato contra marca + modelo canônico
        for (CatalogEntry entry : catalog) {
            if (entry.cleanedFull().equals(cleaned)) {
                logger.debug("VehicleNormalizer: match exato completo '{}' → '{}'", rawModel, entry.normalized());
                return entry.normalized();
            }
        }

        // Fase 1b — match exato contra o nome do modelo isolado (quando o portal/anúncio omite a marca)
        // Ordena por comprimento decrescente para que compostos ("Corolla Cross", "Onix Plus") tenham precedência
        List<CatalogEntry> sortedByModelLen = catalog.stream()
                .sorted((e1, e2) -> Integer.compare(e2.cleanedModel().length(), e1.cleanedModel().length()))
                .toList();
        for (CatalogEntry entry : sortedByModelLen) {
            if (entry.cleanedModel().equals(cleaned)) {
                logger.debug("VehicleNormalizer: match exato modelo '{}' → '{}'", rawModel, entry.normalized());
                return entry.normalized();
            }
        }

        // Fase 2 — match fuzzy com score combinado (máximo entre marca+modelo e apenas modelo)
        CatalogEntry best = null;
        double bestScore  = 0.0;

        for (CatalogEntry entry : sortedByModelLen) {
            double scoreFull = combinedScore(cleaned, entry.cleanedFull());
            double scoreModel = combinedScore(cleaned, entry.cleanedModel());
            double score = Math.max(scoreFull, scoreModel);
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

        // 3.1 Protege modelos compostos onde uma das palavras é ruído comum (ex: "onix plus")
        step = step.replaceAll("\\bonix\\s+plus\\b", "onix_plus");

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

        // 6. Remover tokens de ruído e tokens que são anos ou cilindradas.
        //    Protege tokens em MODEL_NUMBERS (ex: "208", "2008", "3008", "03").
        return tokens.stream()
                .filter(t -> !NOISE_TOKENS.contains(t))
                .filter(t -> MODEL_NUMBERS.contains(t) || !YEAR_PATTERN.matcher(t).matches())
                .filter(t -> MODEL_NUMBERS.contains(t) || !DISPLACEMENT_PATTERN.matcher(t).matches())
                .map(t -> t.equals("onix_plus") ? "onix plus" : t)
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
     * @param normalized   forma canônica para exibição (ex: {@code "Volkswagen Gol"})
     * @param cleanedFull  marca + modelo limpos para comparação (ex: {@code "volkswagen gol"})
     * @param cleanedModel apenas o modelo limpo para comparação (ex: {@code "gol"})
     */
    private record CatalogEntry(String normalized, String cleanedFull, String cleanedModel) {}
}
