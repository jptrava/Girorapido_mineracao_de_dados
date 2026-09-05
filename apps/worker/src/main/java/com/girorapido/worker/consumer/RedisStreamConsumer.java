package com.girorapido.worker.consumer;

import com.girorapido.worker.job.ListingsIngestionJob;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.connection.stream.Consumer;
import org.springframework.data.redis.connection.stream.MapRecord;
import org.springframework.data.redis.connection.stream.ReadOffset;
import org.springframework.data.redis.connection.stream.StreamOffset;
import org.springframework.data.redis.stream.StreamMessageListenerContainer;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;

@Component
public class RedisStreamConsumer {
    private final Logger logger = LoggerFactory.getLogger(RedisStreamConsumer.class);

    @Value("${app.redis.stream-name}")
    private String STREAM_KEY;

    @Value("${app.redis.consumer-group}")
    private String GROUP_NAME;

    @Value("${app.redis.consumer-name}")
    private String CONSUMER_NAME;

    private final StringRedisTemplate redisTemplate;
    private final ListingsIngestionJob listingsIngestionJob;

    private StreamMessageListenerContainer<String, MapRecord<String, String, String>> container;

    public RedisStreamConsumer(StringRedisTemplate redisTemplate, ListingsIngestionJob listingsIngestionJob) {
        this.listingsIngestionJob = listingsIngestionJob;
        this.redisTemplate = redisTemplate;
    }

    @PostConstruct
    public void start() {
        StreamMessageListenerContainer.StreamMessageListenerContainerOptions<String, MapRecord<String, String, String>> options =
                StreamMessageListenerContainer.StreamMessageListenerContainerOptions.builder().pollTimeout(Duration.ofSeconds(2)).batchSize(10).build();

        var connectionFactory = redisTemplate.getConnectionFactory();

        if (connectionFactory == null) {
            throw new IllegalStateException("RedisConnectionFactory is not configured");
        }

        container = StreamMessageListenerContainer.create(connectionFactory, options);

        container.receive(Consumer.from(GROUP_NAME, CONSUMER_NAME), StreamOffset.create(STREAM_KEY, ReadOffset.lastConsumed()), this::handleMessage);

        container.start();

        logger.info("Redis Stream consumer started. stream={}, group={}, consumer={}", STREAM_KEY, GROUP_NAME, CONSUMER_NAME);
    }

    private void handleMessage(MapRecord<String, String, String> message) {
        try {
            logger.info("Redis Stream message received. id={}, message={}", message.getId(), message);

            listingsIngestionJob.process(message);

            acknowledge(message);
        } catch (Exception e) {
            logger.info("Error processing Redis Stream message. id={}", message.getId(), e);
        }
    }

    private void acknowledge(MapRecord<String, String, String> message) {
        redisTemplate.opsForStream().acknowledge(GROUP_NAME, message);

        logger.debug("Redis Stream message acknowledged. id={}", message.getId());
    }

    @PreDestroy
    public void stop() {
        if (container != null) {
            container.stop();
        }

        logger.info("Redis Stream consumer stopped. stream={}, group={}, consumer={}", STREAM_KEY, GROUP_NAME, CONSUMER_NAME);
    }
}
