package com.girorapido.worker.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.data.redis.connection.stream.ReadOffset;
import org.springframework.data.redis.core.RedisCallback;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Value;

@Component
public class RedisStreamInitializer implements CommandLineRunner {
    private final Logger logger = LoggerFactory.getLogger(RedisStreamInitializer.class);

    @Value("${app.redis.stream-name}")
    private String STREAM_KEY;

    @Value("${app.redis.consumer-group}")
    private String GROUP_NAME;

    private final StringRedisTemplate redisTemplate;

    public RedisStreamInitializer(StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    @Override
    public void run(String... args) {
        createConsumerGroup();
    }

    private void createConsumerGroup() {
        try {
            redisTemplate.execute((RedisCallback<Void>) connection -> {
                connection.streamCommands().xGroupCreate(STREAM_KEY.getBytes(), GROUP_NAME, ReadOffset.from("0-0"), true);
                return null;
            });

            logger.info("Consumer group created: {}", GROUP_NAME);

        } catch (Exception e) {
            if (isBusyGroupException(e)) {
                logger.info("Redis Stream consumer group already exists: {}", GROUP_NAME);
                return;
            }

            throw new IllegalStateException("It wasn't possible to create the Redis Stream consumer group", e);
        }
    }

    private boolean isBusyGroupException(Exception e) {
        Throwable cause = e;

        while (cause != null) {
            if (cause.getMessage() != null && cause.getMessage().contains("BUSYGROUP")) {
                return true;
            }
            cause = cause.getCause();
        }

        return false;
    }
}
