// ============================================================
// Output Redis — Publicação direta no Redis Stream
// Consumido pelo apps/worker (ListingsIngestionJob.java)
// ============================================================

import { Redis } from "ioredis";
import { log } from "../utils/logger.js";
import type { ScrapedVehicle } from "../types.js";

/**
 * Publica os veículos coletados diretamente no Redis Stream.
 * Formato 100% alinhado com o ListingsIngestionJob.java do apps/worker.
 */
export async function sendToRedis(
  vehicles: ScrapedVehicle[],
  redisUrl: string,
  streamKey: string = "girorapido:events"
): Promise<void> {
  if (vehicles.length === 0) {
    log.info("Nenhum veículo para publicar no Redis.");
    return;
  }

  log.info(`Conectando ao Redis para publicar ${vehicles.length} veículos...`, {
    redisUrl,
    streamKey,
  });

  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });

  try {
    await redis.connect();

    // Usar pipeline para enviar todas as mensagens em batch (alta performance)
    const pipeline = redis.pipeline();

    for (const vehicle of vehicles) {
      pipeline.xadd(
        streamKey,
        "*",
        "externalId", vehicle.externalId,
        "portal", vehicle.portal,
        "model", vehicle.model,
        "brand", vehicle.brand,
        "price", String(vehicle.price),
        "location", vehicle.location,
        "city", vehicle.city || "",
        "seenAt", vehicle.seenAt,
        "store", vehicle.sellerName || "",
        "mileage", vehicle.odometer ? String(vehicle.odometer) : "",
        "vehicleYear", vehicle.yearModel ? String(vehicle.yearModel) : "",
        "originalUrl", vehicle.url || "",
        "publishedAt", vehicle.publishedAt || "",
        "version", vehicle.version || "",
        "transmission", vehicle.transmission || ""
      );
    }

    const results = await pipeline.exec();
    const errors = (results || []).filter(([err]) => err !== null);

    if (errors.length > 0) {
      log.warn(`Algumas mensagens falharam ao publicar no Redis Stream`, {
        falhas: errors.length,
        sucessos: vehicles.length - errors.length,
      });
    } else {
      log.info(
        `✅ Sucesso! ${vehicles.length} veículos publicados no Redis Stream "${streamKey}".`
      );
    }
  } catch (error) {
    const err = error as Error;
    log.error(`Erro fatal ao publicar no Redis Stream`, { error: err.message });
    throw error;
  } finally {
    redis.disconnect();
  }
}
