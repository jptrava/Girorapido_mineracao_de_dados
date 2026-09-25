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

        String normalizedModel = vehicleNormalizer.normalize(buildRawModelText(payload));

        Instant seenAt = payload.seenAt();

        Optional<DealerListing> existingListing = dealerListingRepository
                .findByPortalAndExternalId(payload.portal(), payload.externalId());

        if (existingListing.isPresent()) {
            DealerListing listing = existingListing.get();
            listing.updateFrom(payload, normalizedModel, seenAt);
            dealerListingRepository.save(listing);
        } else {
            DealerListing listing = DealerListing.create(payload, normalizedModel, seenAt);
            dealerListingRepository.save(listing);
        }

        logger.info("Listing ingested: externalId={}, portal={}, normalized={}",
                payload.externalId(), payload.portal(), normalizedModel);
    }

    private RawListingPayload deserialize(MapRecord<String, String, String> record) {
        Map<String, String> values = record.getValue();

        return new RawListingPayload(
                values.get("externalId"),
                values.get("portal"),
                values.get("model"),
                new BigDecimal(values.get("price")),
                values.get("location"),
                Instant.parse(values.get("seenAt")),
                values.get("store"),
                parseInteger(values.get("mileage")),
                parseInteger(values.get("vehicleYear")),
                values.get("originalUrl"),
                parseInstant(values.get("publishedAt")),
                values.get("brand"),
                values.get("city")
        );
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
     * Retorna null se o valor estiver ausente ou vazio — nenhum dado é inventado.
     */
    private Integer parseInteger(String value) {
        if (value == null || value.isBlank()) return null;
        return Integer.valueOf(value);
    }

    /**
     * Parse seguro para campos de data opcionais do Redis.
     * Retorna null se o valor estiver ausente ou vazio — nenhum dado é inventado.
     */
    private Instant parseInstant(String value) {
        if (value == null || value.isBlank()) return null;
        return Instant.parse(value);
    }
}