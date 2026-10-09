// ============================================================
// API de Detalhe — busca seletiva de CreatedDate
// ============================================================

import { fetchWebmotorsApi, getNextProxy } from "./webmotors-client.js";
import { buildDetailApiUrl } from "../utils/slug.js";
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
  const dir = dirname(CACHE_FILE);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2), "utf-8");
}

/**
 * Para uma lista de SearchResults, busca o CreatedDate na API de detalhe
 * apenas para anúncios novos (que não estão no cache).
 *
 * Retorna um mapa de externalId → publishedAt (ISO string ou null).
 */
export async function fetchPublishedDates(
  items: WebmotorsSearchResult[],
  config: ScraperInput
): Promise<Map<string, string | null>> {
  const cache = loadSeenCache();
  const result = new Map<string, string | null>();

  // Separar novos (sem cache) e já conhecidos
  const newItems: WebmotorsSearchResult[] = [];

  for (const item of items) {
    const id = String(item.UniqueId);
    if (id in cache) {
      // Já temos o publishedAt em cache
      result.set(id, cache[id]);
    } else {
      newItems.push(item);
    }
  }

  const cachedCount = items.length - newItems.length;
  log.info(
    `Detalhe: ${cachedCount} em cache, ${newItems.length} novos para buscar`
  );

  if (newItems.length === 0) {
    return result;
  }

  // Buscar detalhe dos novos com concorrência limitada
  const concurrency = config.detailConcurrency;
  let completed = 0;
  let errors = 0;

  for (let i = 0; i < newItems.length; i += concurrency) {
    const batch = newItems.slice(i, i + concurrency);

    const promises = batch.map(async (item) => {
      const id = String(item.UniqueId);
      try {
        const url = buildDetailApiUrl(item);
        const detail = await fetchWebmotorsApi<WebmotorsDetailResponse>(url, {
          proxyUrls: config.proxyUrls,
        });

        // Extrair CreatedDate (data de criação do anúncio)
        let publishedAt: string | null = null;

        if (
          detail.CreatedDate &&
          detail.CreatedDate !== "0001-01-01T00:00:00"
        ) {
          // Normalizar para ISO 8601 com timezone
          publishedAt = normalizeDate(detail.CreatedDate);
        }

        result.set(id, publishedAt);
        cache[id] = publishedAt;
        completed++;
      } catch (error) {
        const err = error as Error;
        log.warn(`Erro ao buscar detalhe do anúncio ${id}`, {
          error: err.message,
        });
        // Erro não vai para o cache: a próxima coleta tenta de novo e o worker
        // preenche published_at quando a data chegar (docs/dados.md, seção 2.8).
        result.set(id, null);
        errors++;
        completed++;
      }
    });

    await Promise.all(promises);

    log.progress(completed, newItems.length, "Detalhes buscados");

    // Delay entre batches
    if (i + concurrency < newItems.length && config.detailDelayMs > 0) {
      await new Promise((r) => setTimeout(r, config.detailDelayMs));
    }
  }

  // Salvar cache atualizado
  saveSeenCache(cache);

  log.info(`Busca de detalhe concluída`, {
    total: newItems.length,
    sucesso: completed - errors,
    erros: errors,
  });

  return result;
}

/**
 * Normaliza a data retornada pela Webmotors para ISO 8601.
 *
 * A API retorna formatos como:
 * - "2026-09-03T19:38:03.17" (sem timezone)
 * - "2026-09-15T08:32:40.213793+00:00" (com timezone)
 */
function normalizeDate(dateStr: string): string {
  try {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toISOString();
  } catch {
    return dateStr;
  }
}
