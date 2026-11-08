package com.girorapido.worker.privatelisting.fipe;

import com.girorapido.worker.privatelisting.fipe.FipeClient.Named;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Preço FIPE de um anúncio de particular da OLX. Regra de ouro: <b>só devolve preço quando o casamento é
 * certo</b>; na dúvida devolve vazio e o anúncio fica sem referência (nunca uma média de versões).
 *
 * <p>A OLX usa um catálogo parecido com o da FIPE, mas não igual ("Onix Hatch LT 1.0 12V Flex Mec. 4P" ×
 * "ONIX HATCH LT 1.0 12V Flex 5p Mec."). O nome da versão casa com um modelo FIPE quando os dois têm o mesmo
 * conjunto de termos (sem acento, ordem, portas e "flex"), e esse modelo é único na marca. O ano e o
 * combustível escolhem o código de ano ({@code 2025-5}).
 */
@Service
public class FipeReferenceService {

    private static final Duration FOUND_TTL = Duration.ofDays(3);
    private static final Duration MISSING_TTL = Duration.ofDays(1);
    private static final Duration LIST_TTL = Duration.ofHours(12);

    private record Cached(Optional<BigDecimal> price, Instant at) {}
    private record CachedList(List<Named> items, Instant at) {}

    private final FipeClient client;
    private final Map<String, Cached> references = new ConcurrentHashMap<>();
    private final Map<String, CachedList> lists = new ConcurrentHashMap<>();

    public FipeReferenceService(FipeClient client) {
        this.client = client;
    }

    /**
     * @param brand   marca como está em {@code private_listings} (ex.: VOLKSWAGEN)
     * @param version {@code vehicle_model} da OLX (ex.: "Polo Track 1.0 Flex 12V 5P")
     * @param fuel    combustível da OLX ("Flex", "Gasolina"...); pode ser nulo
     * @throws FipeClient.FipeUnavailableException FIPE fora do ar ou limite excedido
     */
    public Optional<BigDecimal> referencePrice(String brand, String version, int year, String fuel) {
        String key = String.join("|", brand, version, String.valueOf(year), String.valueOf(fuel));
        Cached cached = references.get(key);
        if (cached != null && Instant.now().isBefore(cached.at().plus(cached.price().isPresent() ? FOUND_TTL : MISSING_TTL))) {
            return cached.price();
        }
        Optional<BigDecimal> price = lookup(brand, version, year, fuel);
        references.put(key, new Cached(price, Instant.now()));
        return price;
    }

    private Optional<BigDecimal> lookup(String brand, String version, int year, String fuel) {
        Optional<Named> fipeBrand = uniqueBrand(brand);
        if (fipeBrand.isEmpty()) {
            return Optional.empty();
        }
        String brandCode = fipeBrand.get().code();

        Set<String> wanted = tokens(version);
        List<Named> models = cachedList("models/" + brandCode, () -> client.models(brandCode)).stream()
                .filter(m -> tokens(m.name()).equals(wanted))
                .toList();
        if (models.size() != 1) {
            return Optional.empty(); // nenhum ou ambíguo
        }
        String modelCode = models.get(0).code();

        Optional<Named> yearEntry = yearCode(client.years(brandCode, modelCode), year, fuel);
        if (yearEntry.isEmpty()) {
            return Optional.empty();
        }
        return client.price(brandCode, modelCode, yearEntry.get().code()).map(FipeClient.Price::value);
    }

    /** Marca da FIPE ("VW - VolksWagen") que contém a marca do anúncio (ou o inverso); só se for uma. */
    private Optional<Named> uniqueBrand(String brand) {
        String wanted = plain(brand);
        List<Named> hits = cachedList("brands", client::brands).stream()
                .filter(b -> {
                    String name = plain(b.name());
                    return name.contains(wanted) || wanted.contains(name);
                })
                .toList();
        return hits.size() == 1 ? Optional.of(hits.get(0)) : Optional.empty();
    }

    /** Código de ano ({@code 2025-5}): o ano do anúncio e, havendo mais de um combustível, o do anúncio. */
    static Optional<Named> yearCode(List<Named> years, int year, String fuel) {
        List<Named> sameYear = years.stream().filter(y -> y.code().startsWith(year + "-")).toList();
        if (sameYear.size() == 1 && fuel == null) {
            return Optional.of(sameYear.get(0));
        }
        if (fuel == null) {
            return Optional.empty();
        }
        String wantedFuel = plain(fuel);
        List<Named> withFuel = sameYear.stream().filter(y -> plain(y.name()).contains(wantedFuel)).toList();
        return withFuel.size() == 1 ? Optional.of(withFuel.get(0)) : Optional.empty();
    }

    /**
     * Termos de um nome de versão para comparação: sem acento, sem portas ("4p"), sem "flex" (o combustível
     * vem pelo código de ano), "aut"/"mec" padronizados e pontuação como separador.
     */
    static Set<String> tokens(String name) {
        String s = plain(name)
                .replaceAll("[()]", " ")
                .replaceAll("f\\.?\\s?power|flexpower|total\\s*flex|t\\.flex|tot\\.flex", " flex ")
                .replaceAll("\\baut\\.?(?=\\s|$)|automatic[oa]", " aut ")
                .replaceAll("\\bmec\\.?(?=\\s|$)|manual|mecanic[oa]", " mec ")
                .replaceAll("\\b\\dp\\b", " ")
                .replaceAll("[./,\\-]", " ");
        return Arrays.stream(s.split("\\s+"))
                .filter(t -> !t.isBlank() && !t.equals("flex"))
                .collect(Collectors.toSet());
    }

    private static String plain(String s) {
        return Normalizer.normalize(s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).trim();
    }

    private List<Named> cachedList(String key, java.util.function.Supplier<List<Named>> loader) {
        CachedList cached = lists.get(key);
        if (cached != null && Instant.now().isBefore(cached.at().plus(LIST_TTL))) {
            return cached.items();
        }
        List<Named> items = loader.get();
        lists.put(key, new CachedList(items, Instant.now()));
        return items;
    }
}
