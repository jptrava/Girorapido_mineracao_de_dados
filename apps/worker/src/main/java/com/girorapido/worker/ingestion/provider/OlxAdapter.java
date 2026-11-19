package com.girorapido.worker.ingestion.provider;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.girorapido.worker.entity.PrivateListing;
import com.girorapido.worker.ingestion.CanonicalListing;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Instant;
import java.time.Year;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Traduz um anúncio de particular da busca da OLX (o objeto do {@code ads[]} que o scraper publica
 * como payload) para {@link CanonicalListing}. Só copia campos conhecidos: nome e telefone do
 * anunciante nunca passam daqui.
 *
 * <p>{@code model} sai nulo de propósito: {@code vehicle_model} da OLX é a versão no padrão FIPE
 * ("Polo Track 1.0 Flex 12V 5P"). Quem descobre o modelo é o {@code PrivateListingService}, entre os
 * alvos da semana. A marca vai bruta em {@code brand}; a versão vai em {@code rawModel} e {@code version}.
 */
@Component
public class OlxAdapter implements ProviderAdapter {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<Map<String, Object>> MAP_TYPE = new TypeReference<>() {};

    private static final Pattern ENGINE = Pattern.compile("^\\d{1,2}\\.\\d$");
    /** Cilindrada em qualquer ponto da versão FIPE: "Polo Track 1.0 Flex 12V 5P" → 1.0. */
    private static final Pattern ENGINE_IN_VERSION = Pattern.compile("\\b(\\d{1,2})[.,](\\d)\\b");
    private static final int MIN_VEHICLE_YEAR = 1950;

    /** Propriedades da OLX que vão para {@code attributes} (lista fechada, para nada pessoal entrar). */
    private static final Set<String> EXTRA_PROPERTIES = Set.of("fuel", "color");

    @Override
    public String provider() {
        return "olx";
    }

    @Override
    public CanonicalListing toCanonical(String payloadJson, int schemaVersion) {
        if (schemaVersion != 1) {
            throw new IllegalArgumentException("schemaVersion não suportado pelo adapter olx: " + schemaVersion);
        }
        Map<String, Object> ad = parse(payloadJson);

        if (Boolean.TRUE.equals(ad.get("professionalAd"))) {
            throw new IllegalArgumentException("Anúncio profissional: fora do escopo de particulares");
        }

        Map<String, String> props = properties(ad);
        String brand = clean(props.get("vehicle_brand"));
        String version = clean(props.get("vehicle_model"));
        if (brand == null || version == null) {
            throw new IllegalArgumentException("Anúncio sem marca ou modelo");
        }

        BigDecimal price = money(ad.get("price"));
        if (price == null || price.signum() <= 0) {
            throw new IllegalArgumentException("Preço ausente ou não positivo: " + ad.get("price"));
        }

        Integer year = integer(props.get("regdate"));
        if (year == null || year < MIN_VEHICLE_YEAR || year > Year.now().getValue() + 1) {
            throw new IllegalArgumentException("Ano inválido: " + props.get("regdate"));
        }

        String url = clean(asString(ad.get("url")));
        if (url == null) {
            throw new IllegalArgumentException("Anúncio sem url");
        }

        Map<String, Object> location = map(ad.get("locationDetails"));
        String state = clean(asString(location.get("uf")));
        if (state == null || state.length() != 2) {
            throw new IllegalArgumentException("UF inválida: " + state);
        }
        state = state.toUpperCase(Locale.ROOT);

        Integer mileage = integer(props.get("mileage"));
        if (mileage != null && mileage <= 0) {
            mileage = null; // 0 é placeholder de ausência, como na Webmotors
        }

        Map<String, Object> attributes = new HashMap<>();
        putIfPresent(attributes, PrivateListing.ATTR_NEIGHBORHOOD,
                clean(asString(location.getOrDefault("neighbourhood", location.get("neighborhood")))));
        putIfPresent(attributes, PrivateListing.ATTR_OLD_PRICE, money(ad.get("oldPrice")));
        putIfPresent(attributes, PrivateListing.ATTR_IMAGE_URL, firstImage(ad));
        putIfPresent(attributes, "ddd", clean(asString(location.get("ddd"))));
        putIfPresent(attributes, "hasAuction", yesNo(props.get("has_auction")));
        putIfPresent(attributes, "isSettled", yesNo(props.get("is_settled")));
        for (String key : EXTRA_PROPERTIES) {
            putIfPresent(attributes, key, clean(props.get(key)));
        }

        return new CanonicalListing(
                brand,
                null,
                version,
                year,
                version,
                engine(props.get("motorpower"), version),
                WebmotorsAdapter.normalizeTransmission(props.get("gearbox")),
                state,
                clean(asString(location.get("municipality"))),
                price,
                mileage,
                null,
                url,
                WebmotorsAdapter.sanitizePublishedAt(epochSeconds(ad.get("date")), null),
                attributes);
    }

    /** Cilindrada: {@code motorpower} ("1.0") ou, na falta, o início da versão. */
    private static String engine(String motorpower, String version) {
        String mp = clean(motorpower);
        if (mp != null && ENGINE.matcher(mp.replace(',', '.')).matches()) {
            return mp.replace(',', '.');
        }
        var m = ENGINE_IN_VERSION.matcher(version);
        if (m.find()) {
            return m.group(1) + "." + m.group(2);
        }
        return WebmotorsAdapter.extractEngine(version); // elétricos
    }

    /** "R$ 69.900" → 69900. Aceita número puro. */
    static BigDecimal money(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number n) {
            return new BigDecimal(n.toString());
        }
        String s = value.toString().replaceAll("[^0-9,]", "").replace(',', '.');
        try {
            return s.isEmpty() ? null : new BigDecimal(s);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** {@code date} da OLX vem em segundos. */
    private static Instant epochSeconds(Object value) {
        try {
            return value == null ? null : Instant.ofEpochSecond(Long.parseLong(value.toString().trim()));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** "Sim" → true, "Não" → false, ausente ou outro valor → null (a chave não é gravada). */
    private static Boolean yesNo(String value) {
        String v = clean(value);
        if (v == null) {
            return null;
        }
        String norm = Normalizer.normalize(v, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
        return switch (norm) {
            case "sim" -> true;
            case "nao" -> false;
            default -> null;
        };
    }

    private static String firstImage(Map<String, Object> ad) {
        if (ad.get("images") instanceof List<?> images && !images.isEmpty()) {
            return clean(asString(map(images.get(0)).get("originalWebp")));
        }
        return null;
    }

    /** {@code properties}: lista de {@code {name, value}} → mapa. */
    private static Map<String, String> properties(Map<String, Object> ad) {
        Map<String, String> result = new HashMap<>();
        if (ad.get("properties") instanceof List<?> list) {
            for (Object item : list) {
                Map<String, Object> p = map(item);
                String name = asString(p.get("name"));
                String value = asString(p.get("value"));
                if (name != null && value != null) {
                    result.put(name, value);
                }
            }
        }
        return result;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> m ? (Map<String, Object>) m : Map.of();
    }

    private static void putIfPresent(Map<String, Object> target, String key, Object value) {
        if (value != null) {
            target.put(key, value);
        }
    }

    private static Integer integer(String value) {
        String v = clean(value);
        try {
            return v == null ? null : Integer.valueOf(v.replaceAll("[^0-9]", ""));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String asString(Object value) {
        return value == null ? null : value.toString();
    }

    private static String clean(String value) {
        if (value == null) {
            return null;
        }
        String s = value.trim().replaceAll("\\s+", " ");
        return s.isEmpty() ? null : s;
    }

    private static Map<String, Object> parse(String payloadJson) {
        try {
            return MAPPER.readValue(payloadJson, MAP_TYPE);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Payload não é um JSON válido", e);
        }
    }
}
