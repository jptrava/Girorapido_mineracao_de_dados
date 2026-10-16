// ============================================================
// Scraper — Orquestrador de Fatias em Lotes
// Suporta particionamento dinâmico, checkpoint Redis,
// parada antecipada inteligente e parada segura em falta de cota
// ============================================================

import {
  generateDynamicPriceSlices,
  subdivideSlice,
  filterSlices,
} from "../api/price-partitioner.js";
import {
  fetchAllListingsForSlice,
  fetchSliceCount,
} from "../api/listing-api.js";
import {
  fetchPublishedDates,
  retryMissingPublishedDates,
} from "../api/detail-api.js";
import {
  loadCheckpoint,
  saveSliceCheckpoint,
  resetCheckpoint,
} from "../output/checkpoint.js";
import { saveToJson } from "../output/json-output.js";
import { sendToRedis } from "../output/redis-output.js";
import { buildPublicUrl } from "../utils/slug.js";
import { extractStateAbbr } from "../utils/state.js";
import { log } from "../utils/logger.js";
import type {
  ScraperInput,
  PriceSlice,
  WebmotorsSearchResult,
  ScrapedVehicle,
} from "../types.js";

/**
 * Executa o fluxo completo do Scraper em Lotes:
 * 1. Inicializa ou restaura o checkpoint no Redis.
 * 2. Gera fatias de preço dinâmicas baseadas no input (minPrice até maxPrice).
 * 3. Itera fatia a fatia em ciclo fechado:
 *    - Checagem de early-exit (se não houver mais carros até o teto).
 *    - Coleta listagem da fatia (≤ 10k itens).
 *    - Coleta detalhe dos novos (CreatedDate / published_at).
 *    - Despacha para o Redis Stream.
 *    - Registra checkpoint no Redis.
 * 4. Repescagem automática para eventuais anúncios que ficaram sem data.
 */
export async function runScraper(
  config: ScraperInput
): Promise<ScrapedVehicle[]> {
  const startTime = Date.now();
  const scrapedAt = new Date().toISOString();
  const isDryRun = process.env.DRY_RUN === "true";

  log.info("════════════════════════════════════════════════════");
  log.info("  Iniciando Orquestrador em Lotes do Giro Rápido");
  log.info(`  Estado: ${config.state || "Brasil"} | Faixa: R$ ${config.minPrice ?? 0} a R$ ${config.maxPrice}`);
  log.info("════════════════════════════════════════════════════");

  // Reset de checkpoint se requisitado
  if (config.resetCheckpoint) {
    log.info("Flag --reset-checkpoint acionada. Reiniciando do zero...");
    await resetCheckpoint(config.redisUrl);
  }

  // Carregar checkpoint atual
  const checkpoint = await loadCheckpoint(config.redisUrl);
  const completedSet = new Set(checkpoint.completedSlices);

  // Gerar fatias 100% dinâmicas baseadas no input
  let slices = generateDynamicPriceSlices({
    minPrice: config.minPrice,
    maxPrice: config.maxPrice,
    defaultStep: config.priceSliceStep || 5000,
    autoSubdivide: config.autoSubdivideOverLimit ?? false,
  });

  // Aplicar filtros manuais (se houver: --from-price, --to-price, --single-slice)
  slices = filterSlices(slices, {
    fromPrice: config.fromPrice,
    toPrice: config.toPrice,
    singleSlice: config.singleSlice,
  });

  // Filtrar fatias já concluídas
  const pendingSlices = slices.filter((s) => !completedSet.has(s.id));

  log.info(
    `Total de fatias planejadas: ${slices.length} | ` +
    `Já concluídas: ${completedSet.size} | ` +
    `Pendentes para rodar: ${pendingSlices.length}`
  );

  if (pendingSlices.length === 0) {
    log.info("Todas as fatias para o intervalo configurado já foram concluídas no checkpoint!");
    return [];
  }

  const allVehicles: ScrapedVehicle[] = [];
  const itemsNeedingRetry: WebmotorsSearchResult[] = [];

  // ─── Loop de Fatias em Ciclo Fechado ────────────────────────
  try {
    for (let i = 0; i < pendingSlices.length; i++) {
      const slice = pendingSlices[i];
      const sliceIndexStr = `[${i + 1}/${pendingSlices.length}]`;

      log.info(`\n────────────────────────────────────────────────────`);
      log.info(`▶ Executando Fatia ${sliceIndexStr}: ${slice.label} (ID: ${slice.id})`);
      log.info(`────────────────────────────────────────────────────`);

      // Checagem de parada antecipada (Early Exit):
      // Se não há carros nesta faixa nem em nenhuma faixa superior até o maxPrice
      if (config.earlyExitOnZeroCount !== false) {
        const remainingCount = await fetchSliceCount(config, slice.minPrice, config.maxPrice);
        if (remainingCount === 0) {
          const skipped = pendingSlices.length - i;
          log.info(
            `🏁 Nenhum anúncio restante acima de R$ ${slice.minPrice.toLocaleString("pt-BR")}. ` +
            `Finalizando varredura com antecedência (economizadas ${skipped} fatias vazias).`
          );
          break;
        }
      }

      // Coletar listagem da fatia
      const searchResults = await fetchAllListingsForSlice(config, slice);

      if (searchResults.length === 0) {
        log.info(`Fatia ${slice.id} sem anúncios. Marcando como concluída.`);
        if (!isDryRun) {
          await saveSliceCheckpoint(slice.id, 0, config.redisUrl);
        }
        continue;
      }

      // Coletar datas de publicação (CreatedDate) para os novos
      let publishedDates = new Map<string, string | null>();
      if (config.fetchDetailForPublishedAt) {
        publishedDates = await fetchPublishedDates(searchResults, config);
      }

      // Mapear para ScrapedVehicle
      const sliceVehicles = searchResults.map((item) =>
        mapToScrapedVehicle(item, scrapedAt, publishedDates)
      );

      allVehicles.push(...sliceVehicles);

      // Identificar itens que ficaram com publishedAt = null para repescagem posterior
      for (const item of searchResults) {
        const id = String(item.UniqueId);
        if (publishedDates.get(id) === null) {
          itemsNeedingRetry.push(item);
        }
      }

      // Despacho no Redis Stream e Checkpoint por fatia
      if (isDryRun) {
        log.info(`[DRY RUN] Fatia ${slice.id}: ${sliceVehicles.length} veículos coletados (não enviados ao Redis).`);
      } else {
        if (config.redisUrl) {
          await sendToRedis(sliceVehicles, config.redisUrl, config.redisStreamKey);
        }
        await saveSliceCheckpoint(slice.id, sliceVehicles.length, config.redisUrl);
      }

      log.info(`✅ Concluída Fatia ${sliceIndexStr} — ${sliceVehicles.length} veículos processados.`);
    }
  } catch (error) {
    const err = error as Error;
    log.error(`\n⚠️ Varredura interrompida: ${err.message}`);
    log.info(`💾 Progresso preservado com segurança no checkpoint! As fatias anteriores já foram salvas.`);
    log.info(`👉 Para retomar exatamente de onde parou, execute novamente após regularizar o proxy.`);
    if (!isDryRun && allVehicles.length > 0) {
      saveToJson(allVehicles, config.state);
    }
    return allVehicles;
  }

  // ─── Repescagem Automática (se restaram itens sem publishedAt) ──
  if (itemsNeedingRetry.length > 0 && !isDryRun && config.fetchDetailForPublishedAt) {
    log.info(`═══ Repescagem Automática de Datas (${itemsNeedingRetry.length} itens) ═══`);
    const recovered = await retryMissingPublishedDates(itemsNeedingRetry, config);

    if (recovered.size > 0 && config.redisUrl) {
      log.info(`Publicando backfill para ${recovered.size} veículos recuperados...`);
      const backfillVehicles = allVehicles
        .filter((v) => recovered.has(v.externalId))
        .map((v) => ({ ...v, publishedAt: recovered.get(v.externalId)! }));

      await sendToRedis(backfillVehicles, config.redisUrl, config.redisStreamKey);
    }
  }

  // Salvar JSON local completo
  if (!isDryRun && allVehicles.length > 0) {
    saveToJson(allVehicles, config.state);
  }

  // ─── Resumo Final ──────────────────────────────────────────
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const withPublished = allVehicles.filter((v) => v.publishedAt !== null).length;

  log.info("\n════════════════════════════════════════════════════");
  log.info("  RESUMO DA EXECUÇÃO DO ORQUESTRADOR");
  log.info("════════════════════════════════════════════════════", {
    totalColetado: allVehicles.length,
    comPublishedAt: withPublished,
    semPublishedAt: allVehicles.length - withPublished,
    tempoTotalSegundos: elapsed,
    estado: config.state || "Brasil",
    precoMax: config.maxPrice,
  });

  return allVehicles;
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
  const stateAbbr = extractStateAbbr(seller.State);

  return {
    externalId: id,
    portal: "Webmotors",
    model: spec.Model.Value,
    price: item.Prices.Price,
    location: stateAbbr,
    seenAt: scrapedAt,
    publishedAt: publishedDates.get(id) ?? null,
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
