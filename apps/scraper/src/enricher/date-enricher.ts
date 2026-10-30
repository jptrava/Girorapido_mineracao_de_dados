// ============================================================
// Enriquecedor de Datas em Background (Job Assíncrono)
// Busca anúncios no PostgreSQL com published_at IS NULL
// e publica eventos de backfill no Redis Stream
// ============================================================

import { getDbPool, closeDbPool } from "../checker/db.js";
import { fetchWebmotorsApi, sleep } from "../api/webmotors-client.js";
import { normalizeDate, loadSeenCache, saveSeenCache } from "../api/detail-api.js";
import { publishEvents, WEBMOTORS_PROVIDER } from "../output/redis-output.js";
import { log } from "../utils/logger.js";
import type { ScraperInput, WebmotorsDetailResponse } from "../types.js";

export interface NullDateListing {
  id: string;
  externalId: string;
  originalUrl: string;
}

/**
 * Busca no PostgreSQL anúncios ativos do Webmotors sem published_at.
 */
export async function getListingsWithNullPublishedAt(limit: number = 50): Promise<NullDateListing[]> {
  const db = getDbPool();
  const query = `
    SELECT
      id,
      external_id AS "externalId",
      original_url AS "originalUrl"
    FROM listings
    WHERE LOWER(portal) = 'webmotors'
      AND status = 'ACTIVE'
      AND published_at IS NULL
      AND original_url IS NOT NULL
      AND original_url != ''
    ORDER BY last_seen_at DESC
    LIMIT $1
  `;
  const result = await db.query<NullDateListing>(query, [limit]);
  return result.rows;
}

/**
 * Converte a URL pública salva no banco para a URL da API de detalhe interna.
 * Ex: https://www.webmotors.com.br/comprar/chevrolet/onix/.../123
 *  -> https://www.webmotors.com.br/api/detail/car/chevrolet/onix/.../123
 */
export function publicUrlToDetailApiUrl(publicUrl: string): string {
  return publicUrl.replace("/comprar/", "/api/detail/car/");
}

/**
 * Executa a rodada de enriquecimento de datas.
 */
export async function runDateEnricher(config: ScraperInput, limit: number = 100): Promise<number> {
  log.info(`═══ Iniciando Enriquecedor de Datas de Publicação (Limite: ${limit}) ═══`);

  const listings = await getListingsWithNullPublishedAt(limit);
  if (listings.length === 0) {
    log.info("Nenhum anúncio ativo com published_at nulo no PostgreSQL. Nada a enriquecer.");
    return 0;
  }

  log.info(`Encontrados ${listings.length} anúncios sem published_at. Consultando Webmotors...`);

  const cache = loadSeenCache();
  let enrichedCount = 0;
  const eventsToPublish: Array<{
    type: "listing.observed";
    provider: string;
    externalId: string;
    observedAt: string;
    payload: string;
  }> = [];

  for (const item of listings) {
    const detailUrl = publicUrlToDetailApiUrl(item.originalUrl);
    try {
      const detail = await fetchWebmotorsApi<WebmotorsDetailResponse>(detailUrl, {
        proxyUrls: config.proxyUrls,
      });

      if (detail.CreatedDate && detail.CreatedDate !== "0001-01-01T00:00:00") {
        const publishedAt = normalizeDate(detail.CreatedDate);
        cache[item.externalId] = publishedAt;
        enrichedCount++;

        // Montar evento de backfill para o worker
        eventsToPublish.push({
          type: "listing.observed",
          provider: WEBMOTORS_PROVIDER,
          externalId: item.externalId,
          observedAt: new Date().toISOString(),
          payload: JSON.stringify({
            externalId: item.externalId,
            portal: "Webmotors",
            publishedAt,
            url: item.originalUrl,
          }),
        });

        log.info(`Enriquecido anúncio ${item.externalId}: publishedAt = ${publishedAt}`);
      }
    } catch (err) {
      log.warn(`Não foi possível obter detalhe para anúncio ${item.externalId}: ${(err as Error).message}`);
    }

    // Delay suave entre requisições de background
    await sleep(config.detailDelayMs || 1000);
  }

  saveSeenCache(cache);

  // Publicar no Redis Stream para o worker Java efetuar o backfill via ListingIngestionService
  if (eventsToPublish.length > 0 && config.redisUrl) {
    log.info(`Publicando ${eventsToPublish.length} eventos de enriquecimento no Redis...`);
    await publishEvents(eventsToPublish, config.redisUrl, config.redisStreamKey);
    log.info(`✅ Backfill publicado com sucesso no Redis.`);
  }

  await closeDbPool();

  log.info(`Enriquecimento concluído: ${enrichedCount}/${listings.length} anúncios atualizados.`);
  return enrichedCount;
}
