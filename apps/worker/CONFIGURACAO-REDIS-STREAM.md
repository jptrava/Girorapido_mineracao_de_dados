# Configurar o Redis-Stream

Isso deve ser criardo automaticamente no boot do Worker (Spring, com um try/catch ignorando erro "BUSYGROUP" se já existir), pra não depender de passo manual em cada ambiente novo.

1. docker compose -f infrastructure/docker-compose.yml up -d redis
2. docker exec -it girorapido-redis redis-cli
3. XGROUP CREATE listings:ingestion worker-group $ MKSTREAM

.env do consumer

REDIS_URL=redis://localhost:6379          # ou redis://redis:6379 em container
REDIS_STREAM_NAME=listings:ingestion

.env do worker

REDIS_URL=redis://localhost:6379          # ou redis://redis:6379 em container
REDIS_STREAM_NAME=listings:ingestion
REDIS_CONSUMER_GROUP=worker-group
REDIS_CONSUMER_NAME=worker-1              # útil se escalar pra múltiplas instâncias depois

## exemplo de código

Producer
```typescript
// apps/scraper/src/queue/redisPublisher.ts
import Redis from "ioredis";

const redis = new Redis(process.env.REDIS_URL!);
const STREAM = process.env.REDIS_STREAM_NAME!;

export async function publishListing(listing: Record<string, string>) {
  await redis.xadd(STREAM, "*", ...Object.entries(listing).flat());
}
```

Consumer
```java
// application.yml ou via @Value/env
spring.data.redis.url=${REDIS_URL}

@Component
public class ListingsIngestionJob {

    private final StringRedisTemplate redisTemplate;

    @Value("${REDIS_STREAM_NAME}")
    private String streamKey;

    @Value("${REDIS_CONSUMER_GROUP}")
    private String group;

    @Value("${REDIS_CONSUMER_NAME}")
    private String consumer;

    @Scheduled(fixedDelay = 2000)
    public void consume() {
        List<MapRecord<String, Object, Object>> records = redisTemplate.opsForStream()
            .read(Consumer.from(group, consumer),
                  StreamReadOptions.empty().count(10).block(Duration.ofSeconds(2)),
                  StreamOffset.create(streamKey, ReadOffset.lastConsumed()));

        for (var record : records) {
            processListing(record.getValue());
            redisTemplate.opsForStream().acknowledge(streamKey, group, record.getId()); // XACK
        }
    }
}
```

## Rodando o serviço localmente

Injeção de .env

(rodar o postgres e redis caso estejam parados)
1. docker compose -f infrastructure/docker-compose.yml up -d postgres redis
2. export $(grep -v '^#' .env | xargs)
3. mvn spring-boot:run

## Rodando todos os containers

1. docker compose -f infrastructure/docker-compose.yml up -d