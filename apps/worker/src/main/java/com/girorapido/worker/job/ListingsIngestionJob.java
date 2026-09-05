package com.girorapido.worker.job;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import com.girorapido.worker.dto.RawListingPayload;
import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.repository.DealerListingRepository;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.stereotype.Component;

import java.time.Instant;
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
            listing.updateFrom(payload, now);
            dealerListingRepository.save(listing);
        } else {
            DealerListing listing = DealerListing.create(payload.externalId(), payload.portal(), payload.model(), payload.price(), payload.location(), payload.seenAt());
            dealerListingRepository.save(listing);
        }

        logger.info("Message saved in database: {}", record);
    }

    private RawListingPayload deserialize(MapRecord<String, String, String> record) {
        // TODO: posteriormente alinhar com o payload necessário caso haja mudanças
        return new RawListingPayload(
                record.getValue().get("externalId"),
                record.getValue().get("portal"),
                record.getValue().get("model"),
                new java.math.BigDecimal(record.getValue().get("price")),
                record.getValue().get("location"),
                Instant.parse(record.getValue().get("seenAt"))
        );
    }
}