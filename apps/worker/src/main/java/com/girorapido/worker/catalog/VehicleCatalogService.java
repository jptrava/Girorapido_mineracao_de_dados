package com.girorapido.worker.catalog;

import com.girorapido.worker.entity.VehicleModel;
import com.girorapido.worker.ingestion.CanonicalListing;
import com.girorapido.worker.repository.VehicleModelRepository;
import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.text.Normalizer;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Catálogo aberto de modelos ({@code vehicle_models}) e classificação de marca/modelo
 * (docs/dados.md, seção 2.7).
 *
 * <h2>Provedor estruturado (Webmotors)</h2>
 * Marca e modelo chegam separados: são canonizados ({@link #canonicalText}) e, se ainda não
 * existirem, inseridos no catálogo. Nenhum modelo é barrado.
 *
 * <h2>Provedor de texto livre (futuro)</h2>
 * Só há o texto bruto: aplica o match fuzzy contra o catálogo.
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
 * Carregado do banco no startup; entradas novas entram no cache na hora em que são inseridas.
 */
@Component
public class VehicleCatalogService {

    private static final Logger logger = LoggerFactory.getLogger(VehicleCatalogService.class);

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

    /** Cache em memória do catálogo. Substituído (copy-on-write) quando um modelo novo entra. */
    private volatile List<CatalogEntry> catalog = List.of();

    public VehicleCatalogService(VehicleModelRepository vehicleModelRepository) {
        this.vehicleModelRepository = vehicleModelRepository;
    }

    // ------------------------------------------------------------------ //
    //  Lifecycle                                                           //
    // ------------------------------------------------------------------ //

    @PostConstruct
    void loadCatalog() {
        List<VehicleModel> models = vehicleModelRepository.findAll();

        this.catalog = models.stream()
                .map(m -> entry(m.getBrand(), m.getModel(), m.getNormalized()))
                .toList();

        logger.info("Catálogo de modelos carregado com {} modelos.", catalog.size());
    }

    // ------------------------------------------------------------------ //
    //  API pública                                                         //
    // ------------------------------------------------------------------ //

    /** Marca/modelo resolvidos: {@code brand}/{@code model} nulos quando não classificado. */
    public record ResolvedModel(String brand, String model, String normalized) {}

    /**
     * Resolve marca/modelo de um anúncio. Provedor estruturado alimenta o catálogo;
     * texto livre usa o fuzzy. Deve rodar dentro da transação da ingestão.
     */
    public ResolvedModel resolve(CanonicalListing listing) {
        if (listing.brand() != null && listing.model() != null) {
            String brand = canonicalText(listing.brand());
            String model = canonicalText(listing.model());
            register(brand, model);
            return new ResolvedModel(brand, model, brand + " " + model);
        }

        return match(listing.rawModel())
                .map(e -> new ResolvedModel(e.brand(), e.model(), e.normalized()))
                .orElse(new ResolvedModel(null, null, UNCLASSIFIED));
    }

    /**
     * Modelo do catálogo cujo nome abre a versão do anúncio, escolhendo o mais específico
     * ("Onix Plus 1.0" → ONIX PLUS, não ONIX). Usado pelos particulares da OLX, onde só chega a versão
     * no padrão FIPE ("Polo Track 1.0 Flex 12V 5P"). Só lê o catálogo: nunca registra modelo novo.
     *
     * @param brandText marca como a OLX escreve; casa com a marca do catálogo se uma contém a outra
     *                  ("GM - Chevrolet" ~ CHEVROLET)
     */
    public Optional<ResolvedModel> matchByVersion(String brandText, String version) {
        if (brandText == null || version == null) {
            return Optional.empty();
        }
        String brand = canonicalText(brandText);
        List<String> versionTokens = List.of(canonicalText(version).split(" "));

        return catalog.stream()
                .filter(e -> brand.contains(e.brand()) || e.brand().contains(brand))
                .filter(e -> startsWithTokens(versionTokens, List.of(e.model().split(" "))))
                .max(Comparator.comparingInt((CatalogEntry e) -> e.model().split(" ").length)
                        .thenComparingInt(e -> e.model().length()))
                .map(e -> new ResolvedModel(e.brand(), e.model(), e.normalized()));
    }

    private static boolean startsWithTokens(List<String> tokens, List<String> prefix) {
        return tokens.size() >= prefix.size() && tokens.subList(0, prefix.size()).equals(prefix);
    }

    /**
     * Normaliza um texto bruto de modelo para a forma canônica do catálogo (fuzzy).
     *
     * @param rawModel texto bruto (ex: {@code "gol 1.0 4p flex"})
     * @return forma canônica (ex: {@code "VOLKSWAGEN GOL"}) ou {@link #UNCLASSIFIED}
     */
    public String normalize(String rawModel) {
        return match(rawModel).map(CatalogEntry::normalized).orElse(UNCLASSIFIED);
    }

    /**
     * Canonização de marca/modelo: a mesma marca/modelo sempre vira a mesma string
     * (NFKC, sem acento, espaços simples, maiúsculas). Mantém hífen e dígitos: HR-V, C 300.
     */
    public static String canonicalText(String s) {
        String step = Normalizer.normalize(s, Normalizer.Form.NFKC);
        step = Normalizer.normalize(step, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return step.trim().replaceAll("\\s+", " ").toUpperCase(Locale.ROOT);
    }

    // ------------------------------------------------------------------ //
    //  Catálogo aberto                                                     //
    // ------------------------------------------------------------------ //

    /**
     * Insere o modelo no banco se ainda não estiver no cache. O cache só recebe a entrada depois
     * do commit: se a transação da ingestão fizer rollback, a próxima mensagem tenta de novo.
     */
    private void register(String brand, String model) {
        String normalized = brand + " " + model;
        if (isCached(normalized)) {
            return;
        }
        vehicleModelRepository.insertIfAbsent(brand, model);

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    addToCache(brand, model, normalized);
                }
            });
        } else {
            addToCache(brand, model, normalized);
        }
    }

    private boolean isCached(String normalized) {
        return catalog.stream().anyMatch(e -> e.normalized().equals(normalized));
    }

    private synchronized void addToCache(String brand, String model, String normalized) {
        if (isCached(normalized)) {
            return;
        }
        List<CatalogEntry> updated = new ArrayList<>(catalog);
        updated.add(entry(brand, model, normalized));
        catalog = List.copyOf(updated);
        logger.info("Modelo novo no catálogo: {}", normalized);
    }

    private CatalogEntry entry(String brand, String model, String normalized) {
        return new CatalogEntry(brand, model, normalized, clean(normalized), clean(model));
    }

    // ------------------------------------------------------------------ //
    //  Match fuzzy (texto livre)                                           //
    // ------------------------------------------------------------------ //

    private Optional<CatalogEntry> match(String rawModel) {
        if (rawModel == null || rawModel.isBlank()) {
            logger.warn("Modelo nulo ou vazio recebido → '{}'", UNCLASSIFIED);
            return Optional.empty();
        }

        List<CatalogEntry> entries = catalog;
        if (entries.isEmpty()) {
            return Optional.empty();
        }

        String cleaned = clean(rawModel);

        if (cleaned.isBlank()) {
            logger.warn("Modelo '{}' ficou vazio após limpeza → '{}'", rawModel, UNCLASSIFIED);
            return Optional.empty();
        }

        // Fase 1 — match exato contra marca + modelo canônico
        for (CatalogEntry entry : entries) {
            if (entry.cleanedFull().equals(cleaned)) {
                return Optional.of(entry);
            }
        }

        // Fase 1b — match exato contra o nome do modelo isolado (quando o portal/anúncio omite a marca)
        // Ordena por comprimento decrescente para que compostos ("Corolla Cross", "Onix Plus") tenham precedência
        List<CatalogEntry> sortedByModelLen = entries.stream()
                .sorted((e1, e2) -> Integer.compare(e2.cleanedModel().length(), e1.cleanedModel().length()))
                .toList();
        for (CatalogEntry entry : sortedByModelLen) {
            if (entry.cleanedModel().equals(cleaned)) {
                return Optional.of(entry);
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
            return Optional.of(best);
        }

        logger.warn("Sem match no catálogo para '{}' (melhor score={}) → '{}'",
                rawModel, String.format(Locale.ROOT, "%.3f", bestScore), UNCLASSIFIED);
        return Optional.empty();
    }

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
        // HashSet, não Set.of: Set.of lança exceção com token repetido ("gol gol").
        Set<String> tokensA = new HashSet<>(Arrays.asList(a.split(" ")));
        Set<String> tokensB = new HashSet<>(Arrays.asList(b.split(" ")));

        long intersection = tokensA.stream().filter(tokensB::contains).count();

        int denominator = tokensA.size() + tokensB.size();
        if (denominator == 0) return 0.0;

        return (2.0 * intersection) / denominator;
    }

    /**
     * Entrada do catálogo em memória.
     *
     * @param normalized   forma canônica (ex: {@code "VOLKSWAGEN GOL"})
     * @param cleanedFull  marca + modelo limpos para comparação (ex: {@code "volkswagen gol"})
     * @param cleanedModel apenas o modelo limpo para comparação (ex: {@code "gol"})
     */
    private record CatalogEntry(String brand, String model, String normalized,
                                String cleanedFull, String cleanedModel) {}
}
