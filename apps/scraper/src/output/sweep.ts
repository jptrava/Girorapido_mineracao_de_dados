// ============================================================
// Conjunto de IDs vistos na varredura (Redis SET).
// O checker pula a checagem por URL dos anúncios que apareceram na listagem
// nas últimas 24 h. Expira: um ID antigo não pode impedir a checagem de uma venda recente.
// Falha aqui não quebra a coleta: sem o conjunto, o checker checa tudo (comportamento antigo).
// ============================================================

import { Redis } from "ioredis";
import { log } from "../utils/logger.js";

export const SWEEP_SEEN_KEY = "girorapido:sweep:webmotors:seen";
const SWEEP_TTL_SECONDS = 24 * 60 * 60;
const CHUNK_SIZE = 1000;

export async function saveSweepIds(externalIds: string[], redisUrl: string): Promise<void> {
  if (externalIds.length === 0) return;

  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 3, lazyConnect: true });
  try {
    await redis.connect();
    for (let i = 0; i < externalIds.length; i += CHUNK_SIZE) {
      await redis.sadd(SWEEP_SEEN_KEY, ...externalIds.slice(i, i + CHUNK_SIZE));
    }
    await redis.expire(SWEEP_SEEN_KEY, SWEEP_TTL_SECONDS);
  } catch (error) {
    log.warn("Não foi possível gravar os IDs vistos no Redis (checker vai checar todos)", {
      error: (error as Error).message,
    });
  } finally {
    redis.disconnect();
  }
}

export async function resetSweep(redisUrl: string | null): Promise<void> {
  if (!redisUrl) return;
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 3, lazyConnect: true });
  try {
    await redis.connect();
    await redis.del(SWEEP_SEEN_KEY);
  } catch (error) {
    log.warn("Não foi possível limpar os IDs vistos no Redis", { error: (error as Error).message });
  } finally {
    redis.disconnect();
  }
}

/** Retorna vazio quando não há conjunto (expirado ou Redis indisponível): nada é pulado. */
export async function loadSweepIds(redisUrl: string | null): Promise<Set<string>> {
  if (!redisUrl) return new Set();
  const redis = new Redis(redisUrl, { maxRetriesPerRequest: 3, lazyConnect: true });
  try {
    await redis.connect();
    return new Set(await redis.smembers(SWEEP_SEEN_KEY));
  } catch (error) {
    log.warn("Não foi possível ler os IDs vistos no Redis (checker vai checar todos)", {
      error: (error as Error).message,
    });
    return new Set();
  } finally {
    redis.disconnect();
  }
}
