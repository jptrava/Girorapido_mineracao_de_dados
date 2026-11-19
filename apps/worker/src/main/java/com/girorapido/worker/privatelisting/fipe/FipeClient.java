package com.girorapido.worker.privatelisting.fipe;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.function.UnaryOperator;

/**
 * API pública da FIPE (Parallelum v2, carros). Só leitura. Cada chamada faz uma pausa curta para não
 * estourar o limite do serviço; 429 interrompe a rodada ({@link FipeUnavailableException}).
 */
@Component
public class FipeClient {

    /** Item de lista da FIPE (marca, modelo ou ano). */
    public record Named(String code, String name) {}

    /** Preço FIPE de um modelo + ano, com o mês da tabela. */
    public record Price(BigDecimal value, String referenceMonth) {}

    /** FIPE fora do ar ou limite excedido: a rodada para e tenta de novo no dia seguinte. */
    public static class FipeUnavailableException extends RuntimeException {
        public FipeUnavailableException(String message, Throwable cause) {
            super(message, cause);
        }
    }

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<List<Named>> NAMED_LIST = new TypeReference<>() {};
    private static final long PAUSE_MS = 250;

    /** Caminho → corpo JSON, ou {@code null} se 404. Lança {@link FipeUnavailableException} em 429/erro de rede. */
    private final UnaryOperator<String> get;

    @Autowired
    public FipeClient(@Value("${app.fipe.base-url:https://fipe.parallelum.com.br/api/v2}") String baseUrl,
                      @Value("${app.fipe.token:}") String token) {
        this(httpGet(baseUrl, token));
    }

    /** Costura de teste: troca a rede por respostas prontas. */
    FipeClient(UnaryOperator<String> get) {
        this.get = get;
    }

    public List<Named> brands() {
        return list("/cars/brands");
    }

    public List<Named> models(String brandCode) {
        return list("/cars/brands/" + brandCode + "/models");
    }

    public List<Named> years(String brandCode, String modelCode) {
        return list("/cars/brands/" + brandCode + "/models/" + modelCode + "/years");
    }

    /** {@code yearCode} no formato da FIPE, ex.: {@code 2025-5}. Vazio se a FIPE não tem o veículo. */
    public Optional<Price> price(String brandCode, String modelCode, String yearCode) {
        String body = get.apply("/cars/brands/" + brandCode + "/models/" + modelCode + "/years/" + yearCode);
        if (body == null) {
            return Optional.empty();
        }
        try {
            JsonNode json = MAPPER.readTree(body);
            String raw = json.path("price").asText("");
            String digits = raw.replaceAll("[^0-9,]", "").replace(',', '.');
            if (digits.isEmpty()) {
                return Optional.empty();
            }
            return Optional.of(new Price(new BigDecimal(digits), json.path("referenceMonth").asText(null)));
        } catch (IOException | NumberFormatException e) {
            throw new FipeUnavailableException("Resposta inválida da FIPE", e);
        }
    }

    private List<Named> list(String path) {
        String body = get.apply(path);
        if (body == null) {
            return List.of();
        }
        try {
            return MAPPER.readValue(body, NAMED_LIST);
        } catch (IOException e) {
            throw new FipeUnavailableException("Resposta inválida da FIPE: " + path, e);
        }
    }

    private static UnaryOperator<String> httpGet(String baseUrl, String token) {
        HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        return path -> {
            try {
                Thread.sleep(PAUSE_MS);
                HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(baseUrl + path))
                        .timeout(Duration.ofSeconds(20)).header("Accept", "application/json");
                if (token != null && !token.isBlank()) {
                    request.header("X-Subscription-Token", token);
                }
                HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() == 404) {
                    return null;
                }
                if (response.statusCode() != 200) {
                    throw new FipeUnavailableException("FIPE respondeu HTTP " + response.statusCode() + " em " + path, null);
                }
                return response.body();
            } catch (IOException e) {
                throw new FipeUnavailableException("Falha de rede na FIPE: " + path, e);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                throw new FipeUnavailableException("Interrompido", e);
            }
        };
    }
}
