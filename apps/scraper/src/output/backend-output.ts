// ============================================================
// Output Backend — POST para o IngestionController
// ============================================================

import { log } from "../utils/logger.js";
import type { ScrapedVehicle, BackendPayload } from "../types.js";

const BATCH_SIZE = 50;

/**
 * Converte ScrapedVehicle para o contrato do backend (RawListingPayload).
 */
function toBackendPayload(vehicle: ScrapedVehicle): BackendPayload {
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
 * Extrai a sigla do estado a partir do campo state completo.
 * "São Paulo (SP)" → "SP"
 */
function extractStateAbbr(state: string): string {
  const match = state.match(/\(([A-Z]{2})\)/);
  return match ? match[1] : state.substring(0, 2).toUpperCase();
}

/**
 * Envia os veículos coletados ao backend em lotes.
 */
export async function sendToBackend(
  vehicles: ScrapedVehicle[],
  backendUrl: string
): Promise<void> {
  log.info(`Enviando ${vehicles.length} veículos ao backend`, {
    url: backendUrl,
  });

  let sent = 0;
  let errors = 0;

  for (let i = 0; i < vehicles.length; i += BATCH_SIZE) {
    const batch = vehicles.slice(i, i + BATCH_SIZE);
    const payloads = batch.map(toBackendPayload);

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
