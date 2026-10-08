package com.girorapido.worker.ingestion.provider;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.worker.ingestion.CanonicalListing;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Traduz o {@code ScrapedVehicle} do scraper Webmotors (JSON do envelope) para {@link CanonicalListing}.
 *
 * <p>Escopo atual: mapeamento direto, validações obrigatórias e extração de motor.
 * ponytail: as demais regras de limpeza (vocabulário de câmbio, km 0, faixas de ano e de data)
 * são da Parte 3 de docs/dados.md, a cargo do dev de dados.
 */
@Component
public class WebmotorsAdapter implements ProviderAdapter {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private static final Set<String> UFS = Set.of(
            "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
            "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO");

    /** "São Paulo (SP)" → "SP". */
    private static final Pattern STATE_IN_PARENS = Pattern.compile("\\(([A-Z]{2})\\)");

    /** Cilindrada no início da versão: "1.3 T270 ..." → 1.3; aceita vírgula ("1,6"). */
    private static final Pattern ENGINE = Pattern.compile("^\\s*(\\d{1,2})[.,](\\d)\\b");

    private static final Pattern ELECTRIC = Pattern.compile("\\b(ELETRICO|EV|BEV)\\b");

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
            throw new IllegalArgumentException("Payload sem marca e sem modelo");
        }

        BigDecimal price = decimal(json, "price");
        if (price == null || price.signum() <= 0) {
            throw new IllegalArgumentException("Preço ausente ou não positivo: " + json.get("price"));
        }

        String version = text(json, "version");
        Integer mileage = integer(json, "odometer");

        Map<String, Object> attributes = new HashMap<>(json);
        attributes.keySet().removeAll(MAPPED);

        return new CanonicalListing(
                brand,
                model,
                String.join(" ", brand == null ? "" : brand, model == null ? "" : model).trim(),
                integer(json, "yearModel"),
                version,
                extractEngine(version),
                text(json, "transmission"),
                resolveState(text(json, "location"), text(json, "state")),
                text(json, "city"),
                price,
                mileage != null && mileage < 0 ? null : mileage,
                text(json, "sellerName"),
                text(json, "url"),
                instant(json, "publishedAt"),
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
