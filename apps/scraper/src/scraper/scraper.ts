// ============================================================
// Scraper — Orquestrador Principal
// ============================================================

import { fetchAllListings } from "../api/listing-api.js";
import { fetchPublishedDates } from "../api/detail-api.js";
import { saveToJson } from "../output/json-output.js";
import { sendToBackend } from "../output/backend-output.js";
import { sendToRedis } from "../output/redis-output.js";
import { buildPublicUrl } from "../utils/slug.js";
import { log } from "../utils/logger.js";
import type {
  ScraperInput,
  WebmotorsSearchResult,
  ScrapedVehicle,
} from "../types.js";

/**
 * Executa o fluxo completo de scraping:
 * 1. Paginar API de listagem → coletar todos os veículos
 * 2. Para cada veículo novo: buscar API de detalhe → obter CreatedDate
 * 3. Montar ScrapedVehicle[] com todos os campos
 * 4. Salvar JSON local
 * 5. Enviar ao backend (se configurado)
 */
export async function runScraper(
  config: ScraperInput
): Promise<ScrapedVehicle[]> {
  const startTime = Date.now();
  const scrapedAt = new Date().toISOString();

  // ─── Fase 1: Listagem em Massa ───────────────────────────

  log.info("═══ FASE 1: Coleta de Listagem ═══");
  const searchResults = await fetchAllListings(config);

  if (searchResults.length === 0) {
    log.warn("Nenhum veículo encontrado na listagem. Encerrando.");
    return [];
  }

  // ─── Fase 2: Enriquecimento com CreatedDate ──────────────

  let publishedDates = new Map<string, string | null>();

  if (config.fetchDetailForPublishedAt) {
    log.info("═══ FASE 2: Busca de CreatedDate (Detalhe) ═══");
    publishedDates = await fetchPublishedDates(searchResults, config);
  } else {
    log.info("═══ FASE 2: Pulada (fetchDetailForPublishedAt = false) ═══");
  }

  // ─── Fase 3: Montar Payload Final ────────────────────────

  log.info("═══ FASE 3: Montando Payload Final ═══");
  const vehicles = searchResults.map((item) =>
    mapToScrapedVehicle(item, scrapedAt, publishedDates)
  );

  // ─── Fase 4: Output ─────────────────────────────────────

  log.info("═══ FASE 4: Output ═══");

  const isDryRun = process.env.DRY_RUN === "true";

  if (isDryRun) {
    log.info("DRY RUN — imprimindo primeiros 3 veículos:");
    console.log(JSON.stringify(vehicles.slice(0, 3), null, 2));
  } else {
    // Salvar JSON local
    saveToJson(vehicles, config.state);

    // Publicar no Redis Stream (se configurado)
    if (config.redisUrl) {
      await sendToRedis(vehicles, config.redisUrl, config.redisStreamKey);
    } else if (config.backendUrl) {
      // Fallback para backend HTTP legado (se configurado)
      await sendToBackend(vehicles, config.backendUrl);
    } else {
      log.info("Nenhum destino remoto configurado (redisUrl ou backendUrl), apenas salvo local.");
    }
  }

  // ─── Resumo ──────────────────────────────────────────────

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const withPublished = vehicles.filter((v) => v.publishedAt !== null).length;

  log.info("═══ RESUMO ═══", {
    totalVeiculos: vehicles.length,
    comPublishedAt: withPublished,
    semPublishedAt: vehicles.length - withPublished,
    tempoSegundos: elapsed,
    estado: config.state || "Brasil",
    precoMax: config.maxPrice,
  });

  return vehicles;
}

// ────────────────────────────────────────────────────────────
// Mapeamento de SearchResult → ScrapedVehicle
// ────────────────────────────────────────────────────────────

function mapToScrapedVehicle(
  item: WebmotorsSearchResult,
  scrapedAt: string,
  publishedDates: Map<string, string | null>
): ScrapedVehicle {
  const id = String(item.UniqueId);
  const spec = item.Specification;
  const seller = item.Seller;

  // Extrair sigla do estado: "São Paulo (SP)" → "SP"
  const stateAbbr = extractStateAbbr(seller.State);

  return {
    // Campos obrigatórios do backend
    externalId: id,
    portal: "Webmotors",
    model: spec.Model.Value,
    price: item.Prices.Price,
    location: stateAbbr,
    seenAt: scrapedAt,
    publishedAt: publishedDates.get(id) ?? null,

    // Campos extras
    brand: spec.Make.Value,
    version: spec.Version.Value,
    yearFabrication: parseInt(spec.YearFabrication, 10),
    yearModel: Math.floor(spec.YearModel),
    odometer: spec.Odometer || 0,
    fipePercent: item.FipePercent ?? null,
    sellerType: seller.SellerType,
    sellerAdType: seller.AdType?.Value || "",
    sellerName: seller.FantasyName || "",
    city: seller.City || "",
    state: seller.State || "",
    bodyType: spec.BodyType || "",
    transmission: spec.Transmission || "",
    color: spec.Color?.Primary || "",
    armored: spec.Armored || "N",
    vehicleAttributes: (spec.VehicleAttributes || []).map((a) => a.Name),
    goodDeal: !!item.GoodDeal,
    auction: spec.Auction || false,
    longComment: (item.LongComment || "").substring(0, 500),
    url: buildPublicUrl(item),
  };
}

/**
 * Extrai sigla do estado.
 * "São Paulo (SP)" → "SP"
 * "SP" → "SP"
 */
function extractStateAbbr(state: string): string {
  const match = state.match(/\(([A-Z]{2})\)/);
  if (match) return match[1];
  // Se já for sigla
  if (/^[A-Z]{2}$/.test(state)) return state;
  return state.substring(0, 2).toUpperCase();
}
