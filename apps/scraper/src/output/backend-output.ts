// ============================================================
// Output Backend — POST para o IngestionController
// @deprecated — Módulo legado. O fluxo principal usa Redis Stream
//   (redis-output.ts). Mantido apenas como fallback caso redisUrl
//   não esteja configurado.
// ============================================================

import { log } from "../utils/logger.js";
import type { ScrapedVehicle } from "../types.js";

const BATCH_SIZE = 50;

/** Payload enviado ao backend legado. */
interface LegacyBackendPayload {
  externalId: string;
  portal: string;
  model: string;
  brand: string;
  price: number;
  location: string;
  city?: string;
  seenAt: string;
  publishedAt: string | null;
}

/**
 * Converte ScrapedVehicle para o contrato do backend legado.
 */
function toLegacyPayload(vehicle: ScrapedVehicle): LegacyBackendPayload {
  return {
    externalId: vehicle.externalId,
    portal: vehicle.portal,
    model: vehicle.model,
    brand: vehicle.brand,
    price: vehicle.price,
    location: vehicle.location,
    city: vehicle.city || "",
    seenAt: vehicle.seenAt,
    publishedAt: vehicle.publishedAt,
  };
}

/**
 * Envia os veículos coletados ao backend em lotes.
 * @deprecated Usar Redis Stream (sendToRedis) como caminho principal.
 */
export async function sendToBackend(
  vehicles: ScrapedVehicle[],
  backendUrl: string
): Promise<void> {
  log.warn("Usando output backend legado (HTTP POST). Prefira configurar redisUrl.");

  log.info(`Enviando ${vehicles.length} veículos ao backend`, {
    url: backendUrl,
  });

  let sent = 0;
  let errors = 0;

  for (let i = 0; i < vehicles.length; i += BATCH_SIZE) {
    const batch = vehicles.slice(i, i + BATCH_SIZE);
    const payloads = batch.map(toLegacyPayload);

    try {
      const response = await fetch(backendUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payloads),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      }

      sent += batch.length;
      log.progress(sent, vehicles.length, "Enviados ao backend");
    } catch (error) {
      const err = error as Error;
      log.error(`Erro ao enviar lote ao backend`, {
        batch: `${i}-${i + batch.length}`,
        error: err.message,
      });
      errors += batch.length;
    }
  }

  log.info(`Envio ao backend concluído`, { sent, errors });
}
