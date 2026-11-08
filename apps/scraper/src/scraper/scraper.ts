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

/** Acima disso a fatia é dividida ao meio antes de paginar (teto da Webmotors: ~10k). */
const SUBDIVIDE_LIMIT = 9000;

/**
 * Executa o fluxo completo do Scraper em Lotes:
 * 1. Inicializa ou restaura o checkpoint no Redis.
 * 2. Gera fatias de preço dinâmicas baseadas no input (minPrice até maxPrice).
 * 3. Processa uma fila de fatias:
 *    - Early-exit (se não houver mais carros até o teto).
 *    - Divide ao meio a fatia com mais de 9.000 anúncios (quando autoSubdivideOverLimit).
 *    - Coleta listagem e detalhes; despacha para o Redis Stream.
 *    - Grava checkpoint só se a fatia foi coletada por completo.
 * 4. Repescagem das fatias incompletas e dos anúncios sem data.
 */
export async function runScraper(
  config: ScraperInput
): Promise<ScrapedVehicle[]> {
  const startTime = Date.now();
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

  // Rodada manual por faixa (--from-price/--to-price/--single-slice) não zera o checkpoint da varredura completa
  const isPartialRun =
    config.fromPrice != null || config.toPrice != null || !!config.singleSlice;

  // Filtrar fatias já concluídas
  let pendingSlices = slices.filter((s) => !completedSet.has(s.id));

  // Checkpoint com tudo concluído = varredura anterior terminou sem zerar: começa uma nova
  if (pendingSlices.length === 0 && !isPartialRun) {
    log.info("Checkpoint da varredura anterior está completo. Zerando e iniciando nova varredura.");
    if (!isDryRun) {
      await resetCheckpoint(config.redisUrl);
    }
    completedSet.clear();
    pendingSlices = slices;
  }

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
  const incompleteSlices: PriceSlice[] = [];
  const stillIncomplete: PriceSlice[] = [];
  let subdividedCount = 0;

  /**
   * Coleta uma fatia: listagem, detalhes, Redis e checkpoint.
   * Retorna true se a fatia foi coletada por completo.
   */
  const collectSlice = async (slice: PriceSlice): Promise<boolean> => {
    // Hora em que a fatia começou a ser coletada: vira o last_seen_at destes anúncios.
    // Não usar o início da execução, que pode ter sido horas (ou dias) antes.
    const sliceSeenAt = new Date().toISOString();
    const { results: searchResults, complete } = await fetchAllListingsForSlice(config, slice);

    if (searchResults.length === 0) {
      if (complete) {
        log.info(`Fatia ${slice.id} sem anúncios. Marcando como concluída.`);
        if (!isDryRun) {
          await saveSliceCheckpoint(slice.id, 0, config.redisUrl);
        }
      } else {
        log.warn(`Fatia ${slice.id} falhou sem resultados: fica pendente para repescagem.`);
      }
      return complete;
    }

    // Coletar datas de publicação (CreatedDate) para os novos
    let publishedDates = new Map<string, string | null>();
    if (config.fetchDetailForPublishedAt) {
      publishedDates = await fetchPublishedDates(searchResults, config);
    }

    // Mapear para ScrapedVehicle
    const sliceVehicles = searchResults.map((item) =>
      mapToScrapedVehicle(item, sliceSeenAt, publishedDates)
    );

    allVehicles.push(...sliceVehicles);

    // Identificar itens que ficaram com publishedAt = null para repescagem posterior
    for (const item of searchResults) {
      const id = String(item.UniqueId);
      if (publishedDates.get(id) === null) {
        itemsNeedingRetry.push(item);
      }
    }

    // Despacho no Redis Stream e checkpoint (só se a fatia está completa)
    if (isDryRun) {
      log.info(`[DRY RUN] Fatia ${slice.id}: ${sliceVehicles.length} veículos coletados (não enviados ao Redis).`);
    } else {
      if (config.redisUrl) {
        await sendToRedis(sliceVehicles, config.redisUrl, config.redisStreamKey);
      }
      if (complete) {
        await saveSliceCheckpoint(slice.id, sliceVehicles.length, config.redisUrl);
      } else {
        log.warn(`Fatia ${slice.id} incompleta: checkpoint não gravado, será repescada.`);
      }
    }

    log.info(`✅ Fatia ${slice.id} — ${sliceVehicles.length} veículos processados${complete ? "" : " (incompleta)"}.`);
    return complete;
  };

  // ─── Fila de Fatias em Ciclo Fechado ────────────────────────
  const queue: PriceSlice[] = [...pendingSlices];

  try {
    while (queue.length > 0) {
      const slice = queue.shift()!;

      log.info(`\n────────────────────────────────────────────────────`);
      log.info(`▶ Executando Fatia ${slice.label} (ID: ${slice.id}) — restam na fila: ${queue.length}`);
      log.info(`────────────────────────────────────────────────────`);

      // Checagem de parada antecipada (Early Exit):
      // Se não há carros nesta faixa nem em nenhuma faixa superior até o maxPrice
      if (config.earlyExitOnZeroCount !== false) {
        const remainingCount = await fetchSliceCount(config, slice.minPrice, config.maxPrice);
        if (remainingCount === 0) {
          const skipped = queue.length + 1;
          log.info(
            `🏁 Nenhum anúncio restante acima de R$ ${slice.minPrice.toLocaleString("pt-BR")}. ` +
            `Finalizando varredura com antecedência (economizadas ${skipped} fatias vazias).`
          );
          break;
        }
      }

      // Bisseção: fatia acima do teto é dividida antes de paginar (metades voltam para o início da fila)
      if (config.autoSubdivideOverLimit) {
        const count = await fetchSliceCount(config, slice.minPrice, slice.maxPrice);
        if (count > SUBDIVIDE_LIMIT) {
          if (slice.minPrice < slice.maxPrice) {
            const [first, second] = subdivideSlice(slice);
            log.info(`Fatia ${slice.id} tem ${count} anúncios (> ${SUBDIVIDE_LIMIT}): dividindo em ${first.id} e ${second.id}`);
            queue.unshift(first, second);
            subdividedCount++;
            continue;
          }
          log.warn(`Preço isolado ${slice.id} tem ${count} anúncios e não pode ser dividido: coleta ficará incompleta.`);
        }
      }

      const complete = await collectSlice(slice);
      if (!complete) {
        incompleteSlices.push(slice);
      }
    }

    // ─── Repescagem das fatias incompletas (uma passada) ──────
    if (incompleteSlices.length > 0) {
      log.info(`═══ Repescagem de ${incompleteSlices.length} fatia(s) incompleta(s) ═══`);
      for (const slice of incompleteSlices) {
        const complete = await collectSlice(slice);
        if (!complete) {
          log.error(`Fatia ${slice.id} segue incompleta. Rode de novo: o checkpoint preserva o restante.`);
          stillIncomplete.push(slice);
        }
      }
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

  // Varredura concluída por inteiro: zera o checkpoint para a próxima rodada começar do início
  if (!isDryRun && !isPartialRun && stillIncomplete.length === 0) {
    await resetCheckpoint(config.redisUrl);
    log.info("Varredura completa. Checkpoint zerado para a próxima rodada.");
  } else if (stillIncomplete.length > 0) {
    log.warn(`${stillIncomplete.length} fatia(s) incompleta(s): checkpoint mantido, a próxima rodada retoma a partir delas.`);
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
    fatiasDivididas: subdividedCount,
    fatiasIncompletas: stillIncomplete.length,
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
  const localizacao = seller.Localization?.[0];
  const cep = (localizacao?.ZipCode || "").replace(/\D/g, "");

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
    zipCode: cep.length === 8 ? cep : "",
    neighborhood: (localizacao?.Neighborhood || "").trim(),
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
