package com.girorapido.worker.job;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.girorapido.worker.dto.RawListingPayload;
import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.repository.DealerListingRepository;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.Optional;

@Component
public class ListingsIngestionJob {

    private final Logger logger = LoggerFactory.getLogger(ListingsIngestionJob.class);

    private final DealerListingRepository dealerListingRepository;

    public ListingsIngestionJob(DealerListingRepository dealerListingRepository) {
        this.dealerListingRepository = dealerListingRepository;
    }

    public void process(MapRecord<String, String, String> record) {

        RawListingPayload payload = deserialize(record);

        Instant now = Instant.now();

        Optional<DealerListing> existingListing = dealerListingRepository.findByPortalAndExternalId(payload.portal(), payload.externalId());

        if (existingListing.isPresent()) {
            DealerListing listing = existingListing.get();
            listing.updateFrom(payload, payload.model(), now);
            dealerListingRepository.save(listing);
        } else {
            DealerListing listing = DealerListing.create(payload, payload.model(), now);
            dealerListingRepository.save(listing);
        }

        logger.info("Message saved in database: {}", record);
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
                values.get("originalUrl")
        );
    }

    /**
     * Parse seguro para campos inteiros opcionais do Redis.
     * Retorna null se o valor estiver ausente ou vazio — nenhum dado é inventado.
     */
    private Integer parseInteger(String value) {
        if (value == null || value.isBlank()) return null;
        return Integer.valueOf(value);
    }
}