package com.girorapido.worker.ingestion;

import java.time.Instant;
import java.util.Map;

/**
 * Envelope v1 de toda mensagem do stream (docs/dados.md, seção 2.4).
 *
 * @param payload JSON específico do provedor; obrigatório só em {@link #OBSERVED}
 */
public record StreamEnvelope(
        int schemaVersion,
        String provider,
        String type,
        String externalId,
        Instant observedAt,
        String payload
) {
    /** Scraper viu o anúncio no ar (com payload completo). */
    public static final String OBSERVED = "listing.observed";
    /** Checker confirmou que o anúncio continua no ar (HTTP 200). */
    public static final String ALIVE = "listing.alive";
    /** Checker não encontrou mais o anúncio (404/410/redirect). */
    public static final String REMOVED = "listing.removed";

    /** Lê o envelope dos campos da mensagem. Campo ausente/inválido → {@link IllegalArgumentException} (vai para a DLQ). */
    public static StreamEnvelope from(Map<String, String> fields) {
        String type = required(fields, "type");
        String payload = fields.get("payload");
        if (OBSERVED.equals(type) && (payload == null || payload.isBlank())) {
            throw new IllegalArgumentException("Campo 'payload' obrigatório em " + OBSERVED);
        }

        int schemaVersion;
        try {
            schemaVersion = Integer.parseInt(required(fields, "schemaVersion"));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Campo 'schemaVersion' não numérico: " + fields.get("schemaVersion"));
        }

        Instant observedAt;
        try {
            observedAt = Instant.parse(required(fields, "observedAt"));
        } catch (java.time.format.DateTimeParseException e) {
            throw new IllegalArgumentException("Campo 'observedAt' com data inválida: " + fields.get("observedAt"));
        }

        return new StreamEnvelope(schemaVersion, required(fields, "provider"), type,
                required(fields, "externalId"), observedAt, payload);
    }

    private static String required(Map<String, String> fields, String name) {
        String value = fields.get(name);
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Campo obrigatório '" + name + "' ausente ou vazio");
        }
        return value;
    }
}
