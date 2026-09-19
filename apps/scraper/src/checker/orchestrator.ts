// ============================================================
// Orquestrador de Verificação de Status dos Anúncios
// ============================================================

import {
  getActiveListings,
  updateListingSold,
  updateListingLastSeen,
  closeDbPool,
  type ActiveListing,
} from "./db.js";
import { verifyListingUrl, type CheckResult } from "./url-verifier.js";
import { getNextProxy } from "../api/webmotors-client.js";
import { log } from "../utils/logger.js";

export interface CheckerConfig {
  concurrency: number;
  delayMs: number;
  limit?: number;
  dryRun: boolean;
  proxyUrls: string[];
}

export interface CheckerSummary {
  total: number;
  active: number;
  sold: number;
  errors: number;
  durationSeconds: number;
  dryRun: boolean;
}

export function loadCheckerConfig(): CheckerConfig {
  const concurrency = parseInt(process.env.CHECKER_CONCURRENCY || "5", 10);
  const delayMs = parseInt(process.env.CHECKER_DELAY_MS || "300", 10);
  const limit = process.env.CHECKER_LIMIT
    ? parseInt(process.env.CHECKER_LIMIT, 10)
    : undefined;
  const dryRun = process.env.DRY_RUN === "true";
  const proxyUrls = process.env.PROXY_URLS
    ? process.env.PROXY_URLS.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  return {
    concurrency: isNaN(concurrency) || concurrency < 1 ? 5 : concurrency,
    delayMs: isNaN(delayMs) || delayMs < 0 ? 300 : delayMs,
    limit: limit && !isNaN(limit) && limit > 0 ? limit : undefined,
    dryRun,
    proxyUrls,
  };
}

/**
 * Executa a rotina completa de checagem dos anúncios ativos.
 */
export async function runStatusChecker(
  customConfig?: Partial<CheckerConfig>
): Promise<CheckerSummary> {
  const config: CheckerConfig = {
    ...loadCheckerConfig(),
    ...(customConfig || {}),
  };

  const startTime = Date.now();

  log.info("Iniciando rotina de verificação de status...", {
    concurrency: config.concurrency,
    delayMs: config.delayMs,
    dryRun: config.dryRun,
    limit: config.limit ?? "todos",
    proxiesConfigurados: config.proxyUrls.length,
  });

  let listings: ActiveListing[] = [];
  try {
    listings = await getActiveListings(config.limit);
  } catch (error) {
    const err = error as Error;
    log.error("Falha ao consultar anúncios ativos no PostgreSQL", {
      error: err.message,
    });
    await closeDbPool();
    throw err;
  }

  const total = listings.length;
  log.info(`Encontrados ${total} anúncios ativos com URL para verificar.`);

  if (total === 0) {
    await closeDbPool();
    return {
      total: 0,
      active: 0,
      sold: 0,
      errors: 0,
      durationSeconds: 0,
      dryRun: config.dryRun,
    };
  }

  let activeCount = 0;
  let soldCount = 0;
  let errorCount = 0;
  let processed = 0;

  for (let i = 0; i < total; i += config.concurrency) {
    const batch = listings.slice(i, i + config.concurrency);

    await Promise.all(
      batch.map(async (listing) => {
        const proxyUrl = getNextProxy(config.proxyUrls);
        const result: CheckResult = await verifyListingUrl(listing.originalUrl, {
          proxyUrl,
        });

        processed++;

        if (result.status === "SOLD") {
          soldCount++;
          log.info(`[${processed}/${total}] 🛒 VENDIDO / REMOVIDO: ${listing.externalId}`, {
            url: listing.originalUrl,
            motivo: result.reason,
            dryRun: config.dryRun,
          });

          if (!config.dryRun) {
            try {
              await updateListingSold(listing.id, new Date());
            } catch (err) {
              const e = err as Error;
              log.error(`Erro ao atualizar anúncio ${listing.id} como SOLD no banco`, {
                error: e.message,
              });
            }
          }
        } else if (result.status === "ACTIVE") {
          activeCount++;
          log.debug(`[${processed}/${total}] ✅ ATIVO: ${listing.externalId}`);

          if (!config.dryRun) {
            try {
              await updateListingLastSeen(listing.id, new Date());
            } catch (err) {
              const e = err as Error;
              log.error(`Erro ao atualizar heartbeat do anúncio ${listing.id}`, {
                error: e.message,
              });
            }
          }
        } else {
          errorCount++;
          log.warn(`[${processed}/${total}] ⚠️ ERRO/IGNORADO: ${listing.externalId}`, {
            motivo: result.reason,
            statusCode: result.statusCode,
          });
          // Não altera o banco para evitar falsos positivos
        }
      })
    );

    if (config.delayMs > 0 && i + config.concurrency < total) {
      await sleep(config.delayMs);
    }
  }

  await closeDbPool();

  const durationSeconds = Number(((Date.now() - startTime) / 1000).toFixed(1));

  return {
    total,
    active: activeCount,
    sold: soldCount,
    errors: errorCount,
    durationSeconds,
    dryRun: config.dryRun,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
