package com.girorapido.worker.job;

import com.girorapido.worker.dto.RawListingPayload;
import com.girorapido.worker.entity.DealerListing;
import com.girorapido.worker.repository.DealerListingRepository;
import org.springframework.data.redis.connection.stream.Consumer;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.ReadOffset;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.stream.StreamListener;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Optional;

@Component
public class ListingsIngestionJob {

    private final RedisTemplate<String, String> redisTemplate;
    private final DealerListingRepository dealerListingRepository;

    private final String streamName;
    private final String consumerGroup;
    private final String consumerName;

    public ListingsIngestionJob(RedisTemplate<String, String> redisTemplate, DealerListingRepository dealerListingRepository) {
        this.redisTemplate = redisTemplate;
        this.dealerListingRepository = dealerListingRepository;

        this.streamName = "listings";
        this.consumerGroup = "listing-workers";
        this.consumerName = "worker-1";
    }

    public void process() {

        var records = redisTemplate.opsForStream().read(Consumer.from(consumerGroup, consumerName), StreamOffset.create(streamName, ReadOffset.lastConsumed()));

        if (records == null || records.isEmpty()) {
            return;
        }

        for (MapRecord<String, String, String> record : records) {
            processRecord(record);
        }
    }

    private void processRecord(MapRecord<String, String, String> record) {

        RawListingPayload payload = deserialize(record);

        Instant now = Instant.now();

        Optional<DealerListing> existingListing = dealerListingRepository.findByPortalAndExternalId(payload.portal(), payload.externalId());

        if (existingListing.isPresent()) {
            DealerListing listing = existingListing.get();
            listing.markSeen(now);
            dealerListingRepository.save(listing);
        } else {
            DealerListing listing = DealerListing.create(payload.externalId(), payload.portal(), payload.model(), payload.price(), payload.location(), now);
            dealerListingRepository.save(listing);
        }

        redisTemplate.opsForStream().acknowledge(streamName, consumerGroup, record.getId());
    }

    private RawListingPayload deserialize(MapRecord<String, String, String> record) {
        /*
         * Temporariamente simplificado.
         *
         * Aqui posteriormente vamos transformar
         * o payload Redis -> RawListingPayload.
         */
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