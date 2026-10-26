// ============================================================
// API de Detalhe — busca seletiva de CreatedDate
// Resiliente a 403 e sem descarte de anúncios
// ============================================================

import { fetchWebmotorsApi, sleep } from "./webmotors-client.js";
import { buildDetailApiUrl } from "../utils/slug.js";
import { mapWithConcurrency } from "../utils/concurrency.js";
import { log } from "../utils/logger.js";
import type {
  ScraperInput,
  WebmotorsSearchResult,
  WebmotorsDetailResponse,
  SeenIdsCache,
} from "../types.js";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve, dirname } from "path";

const CACHE_FILE = resolve(process.cwd(), "data", "seen-ids.json");

/**
 * Carrega o cache de IDs já vistos com seus publishedAt.
 */
export function loadSeenCache(): SeenIdsCache {
  if (!existsSync(CACHE_FILE)) return {};
  try {
    return JSON.parse(readFileSync(CACHE_FILE, "utf-8"));
  } catch {
    return {};
  }
}

/**
 * Salva o cache de IDs vistos.
 */
export function saveSeenCache(cache: SeenIdsCache): void {
  try {
    const dir = dirname(CACHE_FILE);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), "utf-8");
  } catch (err) {
    log.warn("Não foi possível salvar cache local de IDs (/app/data/seen-ids.json): " + ((err as Error).message || String(err)));
  }
}

/**
 * Busca o CreatedDate na API de detalhe para os veículos fornecidos,
 * utilizando o cache para evitar chamadas redundantes.
 * Retorna um mapa de externalId → publishedAt (ISO string ou null).
 */
export async function fetchPublishedDates(
  items: WebmotorsSearchResult[],
  config: ScraperInput
): Promise<Map<string, string | null>> {
  const cache = loadSeenCache();
  const result = new Map<string, string | null>();

  const newItems: WebmotorsSearchResult[] = [];

  for (const item of items) {
    const id = String(item.UniqueId);
    if (id in cache && cache[id] !== null) {
      result.set(id, cache[id]);
    } else {
      newItems.push(item);
    }
  }

  const cachedCount = items.length - newItems.length;
  log.info(`Detalhes: ${cachedCount} em cache, ${newItems.length} novos para consultar`);

  if (newItems.length === 0) {
    return result;
  }

  const concurrency = Math.max(1, config.detailConcurrency || 3);
  let completed = 0;
  let errors = 0;

  // Fila fluida: cada worker pega o próximo item assim que termina o anterior (sem esperar o lote).
  await mapWithConcurrency(newItems, concurrency, async (item, slot) => {
    const id = String(item.UniqueId);
    try {
      const url = buildDetailApiUrl(item);
      const detail = await fetchWebmotorsApi<WebmotorsDetailResponse>(url, {
        proxyUrls: config.proxyUrls,
        slot,
      });

      let publishedAt: string | null = null;
      if (detail.CreatedDate && detail.CreatedDate !== "0001-01-01T00:00:00") {
        publishedAt = normalizeDate(detail.CreatedDate);
      }

      result.set(id, publishedAt);
      if (publishedAt) {
        cache[id] = publishedAt;
      }
      completed++;
    } catch (error) {
      const err = error as Error;
      log.warn(`Detalhe não obtido para anúncio ${id} (${err.message}). Prosseguindo com publishedAt=null.`);
      // Salva null para não bloquear o lote e permitir backfill assíncrono
      result.set(id, null);
      errors++;
      completed++;
    }

    if (completed % 100 === 0) {
      log.progress(completed, newItems.length, "Detalhes buscados");
    }
    if (config.detailDelayMs > 0) {
      await sleep(config.detailDelayMs);
    }
  });

  saveSeenCache(cache);

  log.info(`Busca de detalhe concluída`, {
    total: newItems.length,
    sucesso: completed - errors,
    errosComNull: errors,
  });

  return result;
}

/**
 * Repescagem automática para anúncios que ficaram com publishedAt=null
 * durante a rodada (executada no final do scraper de forma autônoma).
 */
export async function retryMissingPublishedDates(
  itemsWithNull: WebmotorsSearchResult[],
  config: ScraperInput
): Promise<Map<string, string | null>> {
  if (itemsWithNull.length === 0) return new Map();

  log.info(`Iniciando repescagem automática de ${itemsWithNull.length} anúncio(s) sem data...`);
  const cache = loadSeenCache();
  const recovered = new Map<string, string | null>();

  for (const item of itemsWithNull) {
    const id = String(item.UniqueId);
    try {
      const url = buildDetailApiUrl(item);
      const detail = await fetchWebmotorsApi<WebmotorsDetailResponse>(url, {
        proxyUrls: config.proxyUrls,
        forceCloseConnection: true,
      });

      if (detail.CreatedDate && detail.CreatedDate !== "0001-01-01T00:00:00") {
        const publishedAt = normalizeDate(detail.CreatedDate);
        recovered.set(id, publishedAt);
        cache[id] = publishedAt;
        log.info(`Data recuperada para anúncio ${id}: ${publishedAt}`);
      }
    } catch (err) {
      log.warn(`Repescagem falhou para anúncio ${id}: ${(err as Error).message}`);
    }
    await sleep(1000);
  }

  saveSeenCache(cache);
  return recovered;
}

/**
 * Normaliza a data retornada pela Webmotors para ISO 8601.
 */
export function normalizeDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toISOString();
  } catch {
    return dateStr;
  }
}
