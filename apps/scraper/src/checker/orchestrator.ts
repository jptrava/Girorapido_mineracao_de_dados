// ============================================================
// Orquestrador de Verificação de Status dos Anúncios
// Lê os anúncios ativos no Postgres e publica o resultado como evento no
// Redis Stream (listing.alive / listing.removed). Quem grava é o worker.
// ============================================================

import { getActiveListings, closeDbPool, type ActiveListing } from "./db.js";
import { verifyWithConfirmation, type CheckResult } from "./url-verifier.js";
import { resolveProxy } from "../api/webmotors-client.js";
import { publishEvents, type StreamEvent } from "../output/redis-output.js";
import { loadSweepIds } from "../output/sweep.js";
import { mapWithConcurrency } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";

/** Eventos acumulados antes de cada XADD em bloco. */
const PUBLISH_BLOCK_SIZE = 100;

export interface CheckerConfig {
  concurrency: number;
  delayMs: number;
  limit?: number;
  dryRun: boolean;
  proxyUrls: string[];
  redisUrl: string | null;
  redisStreamKey: string;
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
    redisUrl: process.env.REDIS_URL || null,
    redisStreamKey: process.env.REDIS_STREAM_KEY || "girorapido:events",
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

  if (!config.dryRun && !config.redisUrl) {
    throw new Error("REDIS_URL não definida: o checker publica o resultado no Redis Stream");
  }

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
  await closeDbPool();

  const total = listings.length;
  log.info(`Encontrados ${total} anúncios ativos com URL para verificar.`);

  // Anúncio visto na listagem nas últimas 24 h já está no ar: o scraper já publicou listing.observed
  // (que renova last_seen_at). Só os ausentes da listagem precisam de checagem por URL.
  const seenInSweep = await loadSweepIds(config.redisUrl);
  const toCheck = listings.filter(
    (l) => !(l.portal === "webmotors" && seenInSweep.has(l.externalId))
  );
  log.info(`Pulados (vistos na varredura das últimas 24 h): ${total - toCheck.length}. A verificar por URL: ${toCheck.length}.`);

  let activeCount = 0;
  let soldCount = 0;
  let errorCount = 0;
  let processed = 0;
  const events: StreamEvent[] = [];

  const flushEvents = async (): Promise<void> => {
    if (events.length === 0) return;
    const block = events.splice(0);
    if (!config.dryRun) {
      await publishEvents(block, config.redisUrl!, config.redisStreamKey);
    }
  };

  // Fila fluida: cada worker pega o próximo anúncio assim que termina o anterior.
  await mapWithConcurrency(toCheck, config.concurrency, async (listing, slot) => {
    const result: CheckResult = await verifyWithConfirmation(listing.originalUrl, {
      proxyUrl: resolveProxy(config.proxyUrls, slot),
    });

    processed++;
    const event = {
      provider: listing.portal,
      externalId: listing.externalId,
      observedAt: new Date().toISOString(),
    };

    if (result.status === "SOLD") {
      soldCount++;
      events.push({ ...event, type: "listing.removed" });
      log.info(`[${processed}/${toCheck.length}] 🛒 VENDIDO / REMOVIDO: ${listing.externalId}`, {
        url: listing.originalUrl,
        motivo: result.reason,
      });
    } else if (result.status === "ACTIVE") {
      activeCount++;
      events.push({ ...event, type: "listing.alive" });
      log.debug(`[${processed}/${toCheck.length}] ✅ ATIVO: ${listing.externalId}`);
    } else {
      errorCount++;
      // Bloqueio ou erro de rede: não publica nada, para evitar falso positivo.
      log.warn(`[${processed}/${toCheck.length}] ⚠️ ERRO/IGNORADO: ${listing.externalId}`, {
        motivo: result.reason,
        statusCode: result.statusCode,
      });
    }

    if (events.length >= PUBLISH_BLOCK_SIZE) {
      await flushEvents();
    }
    if (config.delayMs > 0) {
      await sleep(config.delayMs);
    }
  });

  await flushEvents();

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
