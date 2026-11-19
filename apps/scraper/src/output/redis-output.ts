// ============================================================
// Output Redis — Publicação no Redis Stream (envelope v1)
// Consumido pelo apps/worker (RedisStreamConsumer). Contrato: docs/dados.md, seção 2.4.
// ============================================================

import { Redis } from "ioredis";
import { log } from "../utils/logger.js";
import type { ScrapedVehicle } from "../types.js";

export type StreamEventType = "listing.observed" | "listing.alive" | "listing.removed" | "search.completed";

/** Envelope v1: externalId e observedAt ficam fora do payload (alive/removed não têm payload). */
export interface StreamEvent {
  type: StreamEventType;
  /** Chave do adapter no worker (minúsculo, estável). */
  provider: string;
  externalId: string;
  /** ISO-8601 UTC. */
  observedAt: string;
  /** JSON específico do provedor; só em listing.observed e search.completed. */
  payload?: string;
}

const SCHEMA_VERSION = "1";

/** Chave do provedor Webmotors no worker (WebmotorsAdapter). */
export const WEBMOTORS_PROVIDER = "webmotors";

/**
 * Publica os veículos coletados como `listing.observed`, com o ScrapedVehicle completo no payload.
 */
export async function sendToRedis(
  vehicles: ScrapedVehicle[],
  redisUrl: string,
  streamKey: string = "girorapido:events"
): Promise<void> {
  await publishEvents(
    vehicles.map((vehicle) => ({
      type: "listing.observed",
      provider: WEBMOTORS_PROVIDER,
      externalId: vehicle.externalId,
      observedAt: vehicle.seenAt,
      payload: JSON.stringify(vehicle),
    })),
    redisUrl,
    streamKey
  );
}

/**
 * Publica eventos no Redis Stream em um único pipeline (XADD por evento).
 */
export async function publishEvents(
  events: StreamEvent[],
  redisUrl: string,
  streamKey: string
): Promise<void> {
  if (events.length === 0) {
    log.info("Nenhum evento para publicar no Redis.");
    return;
  }

  log.info(`Conectando ao Redis para publicar ${events.length} eventos...`, { streamKey });

  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });

  try {
    await redis.connect();

    const pipeline = redis.pipeline();
    for (const event of events) {
      const fields = [
        "schemaVersion", SCHEMA_VERSION,
        "provider", event.provider,
        "type", event.type,
        "externalId", event.externalId,
        "observedAt", event.observedAt,
      ];
      if (event.payload !== undefined) {
        fields.push("payload", event.payload);
      }
      pipeline.xadd(streamKey, "*", ...fields);
    }

    const results = await pipeline.exec();
    const errors = (results || []).filter(([err]) => err !== null);

    if (errors.length > 0) {
      log.warn(`Algumas mensagens falharam ao publicar no Redis Stream`, {
        falhas: errors.length,
        sucessos: events.length - errors.length,
      });
    } else {
      log.info(`✅ ${events.length} eventos publicados no Redis Stream "${streamKey}".`);
    }
  } catch (error) {
    const err = error as Error;
    log.error(`Erro fatal ao publicar no Redis Stream`, { error: err.message });
    throw error;
  } finally {
    redis.disconnect();
  }
}
