#!/usr/bin/env node
// ============================================================
// Verificador dos anúncios de particular da OLX (a cada 2 dias)
//
// Confere pela URL os anúncios ACTIVE de private_listings e publica no Redis Stream
// listing.alive (200) ou listing.removed (404/410/redirect), provider olx. Quem grava é o worker.
// Visto na busca há menos de 24 h não é conferido (a busca já provou que está no ar).
// 403/erro não publica nada: bloqueio nunca remove anúncio. Quem der erro tem uma repescagem.
// ============================================================

import { getActivePrivateListings, type ActivePrivateListing } from "./db.js";
import { closeDbPool } from "../checker/db.js";
import { verifyWithConfirmation } from "../checker/url-verifier.js";
import { publishEvents, type StreamEvent } from "../output/redis-output.js";
import { mapWithConcurrency } from "../utils/concurrency.js";
import { sleep } from "../api/webmotors-client.js";
import { log } from "../utils/logger.js";

const PROVIDER = "olx";
const PUBLISH_BLOCK_SIZE = 100;
const RETRY_PAUSE_MS = 2 * 60 * 1000;

const int = (name: string, fallback: number): number => {
  const value = parseInt(process.env[name] ?? "", 10);
  return Number.isNaN(value) || value < 0 ? fallback : value;
};

async function main(): Promise<void> {
  const dryRun = process.env.DRY_RUN === "true";
  const redisUrl = process.env.REDIS_URL || null;
  const streamKey = process.env.REDIS_STREAM_KEY || "girorapido:events";
  const proxyUrls = (process.env.OLX_PROXY_URLS ?? process.env.PROXY_URLS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const concurrency = Math.max(1, int("OLX_VERIFICA_CONCORRENCIA", 5));
  const delayMs = int("OLX_VERIFICA_PAUSA_MS", 300);
  const skipHours = int("OLX_VERIFICA_PULAR_HORAS", 24);
  const limit = int("OLX_VERIFICA_LIMITE", 0) || undefined;

  if (!dryRun && !redisUrl) {
    throw new Error("REDIS_URL não definida: o verificador publica o resultado no Redis Stream");
  }

  const listings = await getActivePrivateListings(limit);
  await closeDbPool();

  const cutoff = Date.now() - skipHours * 60 * 60 * 1000;
  const toCheck = listings.filter((l) => new Date(l.lastSeenAt).getTime() < cutoff);
  log.info(`Verificação OLX: ${listings.length} ativos, ${listings.length - toCheck.length} pulados (vistos há < ${skipHours} h), ${toCheck.length} a conferir${dryRun ? " [DRY RUN]" : ""}`, {
    concorrencia: concurrency,
    proxiesConfigurados: proxyUrls.length,
  });

  let alive = 0;
  let removed = 0;
  const events: StreamEvent[] = [];

  const flush = async (): Promise<void> => {
    if (events.length === 0) return;
    const block = events.splice(0);
    if (!dryRun) await publishEvents(block, redisUrl!, streamKey);
  };

  const pass = async (batch: ActivePrivateListing[], label: string): Promise<ActivePrivateListing[]> => {
    const failed: ActivePrivateListing[] = [];
    await mapWithConcurrency(batch, concurrency, async (listing, slot) => {
      const result = await verifyWithConfirmation(listing.originalUrl, { proxyUrls, slot });
      const event = { provider: PROVIDER, externalId: listing.externalId, observedAt: new Date().toISOString() };

      if (result.status === "SOLD") {
        removed++;
        events.push({ ...event, type: "listing.removed" });
        log.info(`${label}🛒 REMOVIDO: ${listing.externalId}`, { motivo: result.reason });
      } else if (result.status === "ACTIVE") {
        alive++;
        events.push({ ...event, type: "listing.alive" });
      } else {
        failed.push(listing);
        log.warn(`${label}⚠️ ERRO/IGNORADO: ${listing.externalId}`, { motivo: result.reason, statusCode: result.statusCode });
      }

      if (events.length >= PUBLISH_BLOCK_SIZE) await flush();
      if (delayMs > 0) await sleep(delayMs);
    });
    await flush();
    return failed;
  };

  const firstErrors = await pass(toCheck, "");
  let remaining = firstErrors;
  if (firstErrors.length > 0) {
    log.info(`═══ Repescagem de ${firstErrors.length} anúncio(s) com erro em ${RETRY_PAUSE_MS / 1000}s ═══`);
    await sleep(RETRY_PAUSE_MS);
    remaining = await pass(firstErrors, "[repescagem] ");
  }

  log.info("═══ Resumo da verificação OLX ═══", {
    ativos: alive,
    removidos: removed,
    recuperados: firstErrors.length - remaining.length,
    errosFinais: remaining.length,
    dryRun,
  });
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    log.error("Erro fatal na verificação da OLX", { error: (error as Error).message });
    process.exit(1);
  });
