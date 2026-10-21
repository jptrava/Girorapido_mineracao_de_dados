// ============================================================
// Checkpoint Centralizado do Scraper (Redis / Arquivo Local)
// Permite retomar varreduras interrompidas exatamente da fatia pendente
// ============================================================

import { Redis } from "ioredis";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";
import { log } from "../utils/logger.js";
import type { ScraperCheckpoint } from "../types.js";

const REDIS_CHECKPOINT_KEY = "girorapido:scraper:checkpoint";
const LOCAL_CHECKPOINT_FILE = resolve(process.cwd(), "data", "scraper-checkpoint.json");

const EMPTY_CHECKPOINT: ScraperCheckpoint = {
  updatedAt: new Date().toISOString(),
  completedSlices: [],
  totalVehiclesScraped: 0,
};

/**
 * Carrega o checkpoint mais recente.
 * Prioriza Redis se redisUrl for fornecido; caso contrário, usa arquivo local.
 */
export async function loadCheckpoint(redisUrl?: string | null): Promise<ScraperCheckpoint> {
  if (redisUrl) {
    let redis: Redis | null = null;
    try {
      redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
      await redis.connect();
      const raw = await redis.get(REDIS_CHECKPOINT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ScraperCheckpoint;
        log.info(`Checkpoint carregado do Redis`, {
          fatiasConcluidas: parsed.completedSlices.length,
          totalVeiculos: parsed.totalVehiclesScraped,
          ultimaFatia: parsed.lastSliceId,
        });
        return parsed;
      }
    } catch (err) {
      log.warn(`Falha ao ler checkpoint do Redis, verificando arquivo local`, {
        error: (err as Error).message,
      });
    } finally {
      if (redis) redis.disconnect();
    }
  }

  // Fallback local
  if (existsSync(LOCAL_CHECKPOINT_FILE)) {
    try {
      const raw = readFileSync(LOCAL_CHECKPOINT_FILE, "utf-8");
      const parsed = JSON.parse(raw) as ScraperCheckpoint;
      log.info(`Checkpoint carregado de arquivo local`, {
        fatiasConcluidas: parsed.completedSlices.length,
      });
      return parsed;
    } catch {
      // Ignora erro
    }
  }

  return { ...EMPTY_CHECKPOINT, updatedAt: new Date().toISOString() };
}

/**
 * Salva a conclusão de uma fatia no checkpoint.
 */
export async function saveSliceCheckpoint(
  sliceId: string,
  vehicleCount: number,
  redisUrl?: string | null
): Promise<void> {
  const current = await loadCheckpoint(redisUrl);

  const completedSet = new Set(current.completedSlices);
  completedSet.add(sliceId);

  const updated: ScraperCheckpoint = {
    updatedAt: new Date().toISOString(),
    completedSlices: Array.from(completedSet),
    totalVehiclesScraped: current.totalVehiclesScraped + vehicleCount,
    lastSliceId: sliceId,
  };

  const payload = JSON.stringify(updated, null, 2);

  // Salvar no Redis se disponível
  if (redisUrl) {
    let redis: Redis | null = null;
    try {
      redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
      await redis.connect();
      await redis.set(REDIS_CHECKPOINT_KEY, payload);
    } catch (err) {
      log.warn(`Não foi possível salvar checkpoint no Redis`, {
        error: (err as Error).message,
      });
    } finally {
      if (redis) redis.disconnect();
    }
  }

  // Sempre salvar cópia local de segurança
  try {
    const dir = dirname(LOCAL_CHECKPOINT_FILE);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(LOCAL_CHECKPOINT_FILE, payload, "utf-8");
  } catch (err) {
    log.warn(`Erro ao salvar checkpoint local`, { error: (err as Error).message });
  }

  log.info(`Checkpoint atualizado: fatia "${sliceId}" salva (+${vehicleCount} veículos, total: ${updated.totalVehiclesScraped})`);
}

/**
 * Reseta o checkpoint (útil para iniciar uma rodada 100% limpa com --reset-checkpoint).
 */
export async function resetCheckpoint(redisUrl?: string | null): Promise<void> {
  if (redisUrl) {
    let redis: Redis | null = null;
    try {
      redis = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 2 });
      await redis.connect();
      await redis.del(REDIS_CHECKPOINT_KEY);
      log.info(`Checkpoint removido do Redis (${REDIS_CHECKPOINT_KEY})`);
    } catch (err) {
      log.warn(`Erro ao deletar checkpoint do Redis`, { error: (err as Error).message });
    } finally {
      if (redis) redis.disconnect();
    }
  }

  if (existsSync(LOCAL_CHECKPOINT_FILE)) {
    try {
      writeFileSync(LOCAL_CHECKPOINT_FILE, JSON.stringify(EMPTY_CHECKPOINT, null, 2), "utf-8");
      log.info(`Checkpoint local resetado (${LOCAL_CHECKPOINT_FILE})`);
    } catch {
      // Ignora
    }
  }
}
