package com.girorapido.worker.job;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.girorapido.worker.dto.RawListingPayload;
import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.processing.normalization.VehicleNormalizer;
import com.girorapido.worker.repository.DealerListingRepository;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

/**
 * Processa mensagens do Redis Stream e persiste anúncios no banco.
 *
 * <p>Pipeline de ingestão:
 * <ol>
 *   <li>Desserializa o {@link MapRecord} em {@link RawListingPayload}</li>
 *   <li>Normaliza o modelo do veículo via {@link VehicleNormalizer}</li>
 *   <li>Busca por listing existente (portal + externalId)</li>
 *   <li>Se existente: atualiza campos mutáveis (merge defensivo)</li>
 *   <li>Se novo: cria e persiste</li>
 * </ol>
 */
@Component
public class ListingsIngestionJob {

    private final Logger logger = LoggerFactory.getLogger(ListingsIngestionJob.class);

    private final DealerListingRepository dealerListingRepository;
    private final VehicleNormalizer vehicleNormalizer;

    public ListingsIngestionJob(DealerListingRepository dealerListingRepository,
                                VehicleNormalizer vehicleNormalizer) {
        this.dealerListingRepository = dealerListingRepository;
        this.vehicleNormalizer = vehicleNormalizer;
    }

    public void process(MapRecord<String, String, String> record) {

        RawListingPayload payload = deserialize(record);

        String rawModelText = buildRawModelText(payload);
        String normalizedModel = vehicleNormalizer.normalize(rawModelText);

        Instant seenAt = payload.seenAt();

        Optional<DealerListing> existingListing = dealerListingRepository
                .findByPortalAndExternalId(payload.portal(), payload.externalId());

        if (existingListing.isPresent()) {
            DealerListing listing = existingListing.get();
            listing.updateFrom(payload, normalizedModel, rawModelText, seenAt);
            dealerListingRepository.save(listing);
        } else {
            DealerListing listing = DealerListing.create(payload, normalizedModel, rawModelText, seenAt);
            dealerListingRepository.save(listing);
        }

        logger.info("Listing ingested: externalId={}, portal={}, normalized={}",
                payload.externalId(), payload.portal(), normalizedModel);
    }

    private RawListingPayload deserialize(MapRecord<String, String, String> record) {
        Map<String, String> values = record.getValue();

        // Validação defensiva: campos obrigatórios devem estar presentes e não-vazios.
        // Sem isso, new BigDecimal(null) ou Instant.parse(null) causam NPE/exceção,
        // travando a mensagem no PEL do Redis sem nunca ser processada.
        requireField(values, "externalId", record);
        requireField(values, "portal", record);
        requireField(values, "price", record);
        requireField(values, "seenAt", record);
        requireField(values, "location", record);

        return new RawListingPayload(
                values.get("externalId"),
                values.get("portal"),
                values.get("model"),
                parseBigDecimal(values.get("price"), "price", record),
                values.get("location"),
                parseRequiredInstant(values.get("seenAt"), "seenAt", record),
                values.get("store"),
                parseInteger(values.get("mileage")),
                parseInteger(values.get("vehicleYear")),
                values.get("originalUrl"),
                parseInstant(values.get("publishedAt")),
                values.get("brand"),
                values.get("city"),
                parseOptionalString(values.get("version")),
                parseOptionalString(values.get("transmission"))
        );
    }

    /**
     * Valida que um campo obrigatório está presente e não-vazio na mensagem do Redis.
     * Lança {@link IllegalArgumentException} com contexto suficiente para diagnóstico.
     */
    private void requireField(Map<String, String> values, String fieldName,
                              MapRecord<String, String, String> record) {
        String value = values.get(fieldName);
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException(
                    "Campo obrigatório '" + fieldName + "' ausente ou vazio na mensagem Redis. "
                    + "messageId=" + record.getId() + ", values=" + values);
        }
    }

    /**
     * Parse seguro de BigDecimal para campos obrigatórios.
     * Lança exceção descritiva em vez de NPE genérico se o valor for inválido.
     */
    private BigDecimal parseBigDecimal(String value, String fieldName,
                                       MapRecord<String, String, String> record) {
        try {
            return new BigDecimal(value);
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException(
                    "Campo '" + fieldName + "' com valor não-numérico: '" + value + "'. "
                    + "messageId=" + record.getId(), e);
        }
    }

    /**
     * Parse seguro de Instant para campos obrigatórios.
     * Lança exceção descritiva em vez de DateTimeParseException genérico.
     */
    private Instant parseRequiredInstant(String value, String fieldName,
                                         MapRecord<String, String, String> record) {
        try {
            return Instant.parse(value);
        } catch (Exception e) {
            throw new IllegalArgumentException(
                    "Campo '" + fieldName + "' com formato de data inválido: '" + value + "'. "
                    + "messageId=" + record.getId(), e);
        }
    }

    /**
     * Monta o texto de entrada do {@link VehicleNormalizer}: "marca modelo" quando a marca
     * está disponível. O catálogo de referência é indexado como "marca modelo" (ex.: "Nissan
     * Kicks"), então sem a marca o matching fuzzy quase nunca atinge o threshold de confiança.
     */
    private String buildRawModelText(RawListingPayload payload) {
        if (payload.brand() == null || payload.brand().isBlank()) {
            return payload.model();
        }
        return payload.brand() + " " + payload.model();
    }

    /**
     * Parse seguro para campos inteiros opcionais do Redis.
     * Retorna null se o valor estiver ausente, vazio ou não-numérico — nenhum dado é inventado.
     */
    private Integer parseInteger(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return Integer.valueOf(value);
        } catch (NumberFormatException e) {
            logger.warn("Valor inteiro inválido ignorado: '{}'", value);
            return null;
        }
    }

    /**
     * Parse seguro para campos de data opcionais do Redis.
     * Retorna null se o valor estiver ausente, vazio ou com formato inválido — nenhum dado é inventado.
     */
    private Instant parseInstant(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return Instant.parse(value);
        } catch (Exception e) {
            logger.warn("Data inválida ignorada: '{}'", value);
            return null;
        }
    }

    /**
     * Converte strings vazias em null para campos opcionais de texto.
     * O scraper envia {@code ""} em vez de omitir; sem isso, o campo fica como string vazia no banco.
     */
    private String parseOptionalString(String value) {
        return (value == null || value.isBlank()) ? null : value;
    }
}