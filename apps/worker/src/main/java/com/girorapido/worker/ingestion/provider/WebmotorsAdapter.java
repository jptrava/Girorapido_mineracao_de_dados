package com.girorapido.worker.ingestion.provider;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.worker.ingestion.CanonicalListing;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.time.Year;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Traduz o {@code ScrapedVehicle} do scraper Webmotors (JSON do envelope) para {@link CanonicalListing}.
 *
 * <p>Implementa as regras de limpeza e sanitização da Parte 3 de docs/dados.md:
 * <ul>
 *   <li>Mapeamento direto e validações obrigatórias (preço, UF, marca/modelo);</li>
 *   <li>Extração de cilindrada/motor a partir da versão;</li>
 *   <li>Vocabulário fechado de transmissão (AUTOMATICO / MANUAL, com fallback para attributes.transmissionRaw);</li>
 *   <li>Tratamento de km zero e negativo como null (odometer = 0 não é 0km no portal);</li>
 *   <li>Sanitização de ano do modelo (faixa [1950, anoAtual + 1]);</li>
 *   <li>Sanitização de publishedAt (entre 2000 e observedAt + 1 dia).</li>
 * </ul>
 */
@Component
public class WebmotorsAdapter implements ProviderAdapter {

    private static final Logger LOGGER = LoggerFactory.getLogger(WebmotorsAdapter.class);
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final Set<String> UFS = Set.of(
            "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
            "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO");

    /** "São Paulo (SP)" → "SP". */
    private static final Pattern STATE_IN_PARENS = Pattern.compile("\\(([A-Z]{2})\\)");

    /** Cilindrada no início da versão: "1.3 T270 ..." → 1.3; aceita vírgula ("1,6"). */
    private static final Pattern ENGINE = Pattern.compile("^\\s*(\\d{1,2})[.,](\\d)\\b");

    private static final Pattern ELECTRIC = Pattern.compile("\\b(ELETRICO|EV|BEV)\\b");

    /** Ano mínimo aceito para veículos automotores seminovos/usados. */
    private static final int MIN_VEHICLE_YEAR = 1950;

    /** Data mínima plausível de publicação online de anúncios Webmotors. */
    private static final Instant MIN_PUBLISHED_AT = Instant.parse("2000-01-01T00:00:00Z");

    /** Campos do payload que viram coluna; o resto vai para {@code attributes}. */
    private static final Set<String> MAPPED = Set.of(
            "externalId", "portal", "seenAt", "brand", "model", "yearModel", "version", "transmission",
            "location", "city", "price", "odometer", "sellerName", "url", "publishedAt");

    @Override
    public String provider() {
        return "webmotors";
    }

    @Override
    public CanonicalListing toCanonical(String payloadJson, int schemaVersion) {
        if (schemaVersion != 1) {
            throw new IllegalArgumentException("schemaVersion não suportado pelo adapter webmotors: " + schemaVersion);
        }

        Map<String, Object> json = parse(payloadJson);

        String brand = text(json, "brand");
        String model = text(json, "model");
        if (brand == null && model == null) {
            // Backfill do enricher: só publishedAt (sem marca, modelo nem preço)
            Instant backfill = sanitizePublishedAt(instant(json, "publishedAt"), instant(json, "seenAt"));
            if (backfill != null && decimal(json, "price") == null) {
                return CanonicalListing.backfillOf(backfill);
            }
            throw new IllegalArgumentException("Payload sem marca e sem modelo");
        }

        BigDecimal price = decimal(json, "price");
        if (price == null || price.signum() <= 0) {
            throw new IllegalArgumentException("Preço ausente ou não positivo: " + json.get("price"));
        }

        String version = text(json, "version");

        // Regra 3.2: odometer = 0 ou negativo é placeholder de ausência de km no portal
        Integer rawMileage = integer(json, "odometer");
        Integer mileage = (rawMileage == null || rawMileage <= 0) ? null : rawMileage;

        // Regra 3.2: vocabulário fechado de transmissão
        String rawTransmission = text(json, "transmission");
        String transmission = normalizeTransmission(rawTransmission);

        // Regra 3.2: ano do modelo dentro de [1950, anoAtual + 1]
        Integer vehicleYear = sanitizeVehicleYear(integer(json, "yearModel"));

        // Regra 3.2: data de publicação dentro de limites temporais plausíveis
        Instant observedAt = instant(json, "seenAt");
        Instant publishedAt = sanitizePublishedAt(instant(json, "publishedAt"), observedAt);

        Map<String, Object> attributes = new HashMap<>(json);
        attributes.keySet().removeAll(MAPPED);

        // Se o câmbio veio preenchido mas não foi reconhecido no vocabulário fechado,
        // guarda o valor bruto em attributes.transmissionRaw para análise (docs/dados.md 3.2 e 3.6)
        if (rawTransmission != null && transmission == null) {
            attributes.put("transmissionRaw", rawTransmission);
        }

        return new CanonicalListing(
                brand,
                model,
                String.join(" ", brand == null ? "" : brand, model == null ? "" : model).trim(),
                vehicleYear,
                version,
                extractEngine(version),
                transmission,
                resolveState(text(json, "location"), text(json, "state")),
                text(json, "city"),
                price,
                mileage,
                text(json, "sellerName"),
                text(json, "url"),
                publishedAt,
                attributes
        );
    }

    /**
     * Cilindrada do início da versão ("1.0", "1.6") ou "ELETRICO"; null quando desconhecida
     * (não inventa valor).
     */
    static String extractEngine(String version) {
        if (version == null) {
            return null;
        }
        String v = Normalizer.normalize(version, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toUpperCase(Locale.ROOT);
        Matcher m = ENGINE.matcher(v);
        if (m.find()) {
            return m.group(1) + "." + m.group(2);
        }
        return ELECTRIC.matcher(v).find() ? "ELETRICO" : null;
    }

    /**
     * Vocabulário fechado de câmbio (docs/dados.md 3.2):
     * "Automática" / "CVT" → AUTOMATICO, "Manual" / "Mecânica" → MANUAL.
     * Retorna null se não reconhecido (o chamador coloca o original em attributes.transmissionRaw).
     */
    static String normalizeTransmission(String raw) {
        if (raw == null) {
            return null;
        }
        String clean = Normalizer.normalize(raw, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .trim()
                .toUpperCase(Locale.ROOT);
        if (clean.startsWith("AUTOMATIC") || clean.equals("AUT") || clean.equals("CVT") || clean.contains("AUTOMATIZAD")) {
            return "AUTOMATICO";
        }
        if (clean.startsWith("MANUAL") || clean.startsWith("MECANIC") || clean.equals("MEC")) {
            return "MANUAL";
        }
        return null;
    }

    /**
     * Valida se o ano do veículo está dentro da faixa plausível [1950, anoAtual + 1].
     */
    static Integer sanitizeVehicleYear(Integer year) {
        if (year == null) {
            return null;
        }
        int maxYear = Year.now().getValue() + 1;
        if (year < MIN_VEHICLE_YEAR || year > maxYear) {
            LOGGER.warn("yearModel fora da faixa permitida [{}, {}]: {}", MIN_VEHICLE_YEAR, maxYear, year);
            return null;
        }
        return year;
    }

    /**
     * Valida se publishedAt está entre o ano 2000 e no máximo 1 dia no futuro em relação à coleta.
     */
    static Instant sanitizePublishedAt(Instant publishedAt, Instant observedAt) {
        if (publishedAt == null) {
            return null;
        }
        Instant max = (observedAt != null ? observedAt : Instant.now()).plus(1, ChronoUnit.DAYS);
        if (publishedAt.isBefore(MIN_PUBLISHED_AT) || publishedAt.isAfter(max)) {
            LOGGER.warn("publishedAt fora da faixa válida (entre 2000 e observedAt + 1d): {}", publishedAt);
            return null;
        }
        return publishedAt;
    }

    /** UF obrigatória: {@code location} já vem como sigla; senão tenta "São Paulo (SP)" em {@code state}. */
    private static String resolveState(String location, String state) {
        if (location != null && UFS.contains(location)) {
            return location;
        }
        if (state != null) {
            Matcher m = STATE_IN_PARENS.matcher(state);
            if (m.find() && UFS.contains(m.group(1))) {
                return m.group(1);
            }
        }
        throw new IllegalArgumentException("UF inválida: location=" + location + ", state=" + state);
    }

    // ------------------------------------------------------------------ //
    //  Leitura do JSON                                                     //
    // ------------------------------------------------------------------ //

    private static Map<String, Object> parse(String payloadJson) {
        try {
            return MAPPER.readValue(payloadJson, new TypeReference<>() {});
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload não é um JSON válido", e);
        }
    }

    /** Texto aparado com espaços simples; vazio → null. */
    private static String text(Map<String, Object> json, String key) {
        Object value = json.get(key);
        if (value == null) {
            return null;
        }
        String s = value.toString().trim().replaceAll("\\s+", " ");
        return s.isEmpty() ? null : s;
    }

    private static BigDecimal decimal(Map<String, Object> json, String key) {
        String s = text(json, key);
        try {
            return s == null ? null : new BigDecimal(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static Integer integer(Map<String, Object> json, String key) {
        BigDecimal d = decimal(json, key);
        return d == null ? null : d.intValue();
    }

    private static Instant instant(Map<String, Object> json, String key) {
        String s = text(json, key);
        try {
            return s == null ? null : Instant.parse(s);
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
