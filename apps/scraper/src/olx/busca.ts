#!/usr/bin/env node
// ============================================================
// Busca semanal de particulares na OLX (docs: oportunidades de compra de particular)
//
// Lê os alvos da semana (private_targets, top 30 por UF) e, para cada um, faz 1 busca por modelo + ano
// filtrada por particular (f=p). Publica no Redis Stream, no envelope v1:
//   - listing.observed  (provider olx): um por anúncio de particular;
//   - search.completed  (provider olx): o alvo + todos os listId da busca. O worker apaga os anúncios do
//     alvo que não voltaram (tabela rotativa).
// Alvo que falha em todas as tentativas não publica nada: o worker mantém os anúncios da semana anterior.
// O custo de proxy cresce com a lista de alvos, nunca com o tamanho do mercado.
// ============================================================

import { getPrivateTargets } from "./db.js";
import { closeDbPool } from "../checker/db.js";
import { buildSearchUrl, fetchOlxPage, ProxyQuotaError } from "./client.js";
import { parseSearchPage, privateAds, slimAd } from "./parser.js";
import { publishEvents, type StreamEvent } from "../output/redis-output.js";
import { sleep } from "../api/webmotors-client.js";
import { log } from "../utils/logger.js";

const PROVIDER = "olx";
const PAGE_SIZE = 50;

interface BuscaConfig {
  dryRun: boolean;
  ignoreWeek: boolean;
  proxyUrls: string[];
  redisUrl: string | null;
  redisStreamKey: string;
  maxAttempts: number;
  pagesPerTarget: number;
  maxRequests: number;
  pauseMs: number;
}

function loadConfig(): BuscaConfig {
  const int = (name: string, fallback: number) => {
    const value = parseInt(process.env[name] ?? "", 10);
    return Number.isNaN(value) || value < 0 ? fallback : value;
  };
  return {
    dryRun: process.env.DRY_RUN === "true",
    ignoreWeek: process.argv.includes("--ignorar-semana"),
    proxyUrls: (process.env.OLX_PROXY_URLS ?? process.env.PROXY_URLS ?? "").split(",").map((s) => s.trim()).filter(Boolean),
    redisUrl: process.env.REDIS_URL || null,
    redisStreamKey: process.env.REDIS_STREAM_KEY || "girorapido:events",
    maxAttempts: Math.max(1, int("OLX_MAX_TENTATIVAS", 10)),
    pagesPerTarget: Math.max(1, int("OLX_PAGINAS_POR_MODELO", 1)),
    maxRequests: Math.max(1, int("OLX_MAX_REQUISICOES", 350)),
    pauseMs: int("OLX_PAUSA_MS", 1500),
  };
}

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.dryRun && !config.redisUrl) {
    throw new Error("REDIS_URL não definida: a busca publica o resultado no Redis Stream");
  }

  const targets = await getPrivateTargets();
  await closeDbPool();

  if (targets.length === 0) {
    log.warn("private_targets vazia: o PrivateTargetsJob (worker) ainda não rodou. Nada a buscar.");
    return;
  }
  if (!config.ignoreWeek && targets.some((t) => !t.currentWeek)) {
    log.warn("A lista de alvos não é da semana atual (o PrivateTargetsJob ainda não rodou). Saindo sem buscar.");
    return;
  }

  log.info(`Busca OLX: ${targets.length} alvos, ${config.pagesPerTarget} página(s) por alvo${config.dryRun ? " [DRY RUN]" : ""}`, {
    proxiesConfigurados: config.proxyUrls.length,
    maxRequisicoes: config.maxRequests,
  });

  const stats = { requests: 0, bytes: 0 };
  let ok = 0;
  let failed = 0;
  let skipped = 0;
  let published = 0;

  for (const target of targets) {
    if (stats.requests >= config.maxRequests) {
      skipped = targets.length - ok - failed;
      log.warn(`Teto de ${config.maxRequests} requisições atingido: ${skipped} alvo(s) ficam para a próxima execução.`);
      break;
    }

    const label = `${target.state} ${target.normalizedModel} ${target.vehicleYear}`;
    const fetchedAt = new Date().toISOString();
    const ads = new Map<number, ReturnType<typeof slimAd>>();
    let complete = true;

    try {
      for (let page = 1; page <= config.pagesPerTarget; page++) {
        const html = await fetchOlxPage(buildSearchUrl(target, page), {
          proxyUrls: config.proxyUrls,
          slot: 0,
          maxAttempts: config.maxAttempts,
          stats,
        });
        const parsed = html === null ? null : parseSearchPage(html);
        if (parsed === null) {
          complete = false; // bloqueio persistente ou página sem payload: nunca tratar como "sem anúncios"
          break;
        }
        const pageAds = privateAds(parsed.ads);
        pageAds.forEach((ad) => ads.set(ad.listId!, slimAd(ad)));
        if (pageAds.length < PAGE_SIZE) break; // última página
      }
    } catch (error) {
      if (error instanceof ProxyQuotaError) {
        log.error(`🚨 ${error.message}. Execução interrompida.`);
        break;
      }
      throw error;
    }

    if (!complete) {
      failed++;
      log.warn(`Alvo ${label}: falhou em todas as tentativas. Nada publicado (os anúncios da semana anterior ficam).`);
    } else {
      ok++;
      published += ads.size;
      log.info(`Alvo ${label}: ${ads.size} anúncios de particular`);

      if (!config.dryRun) {
        const events: StreamEvent[] = [...ads.values()].map((ad) => ({
          type: "listing.observed",
          provider: PROVIDER,
          externalId: String(ad.listId),
          observedAt: fetchedAt,
          payload: JSON.stringify(ad),
        }));
        // Depois dos observed do alvo: o worker troca a tabela por alvo com a lista completa dos listId.
        events.push({
          type: "search.completed",
          provider: PROVIDER,
          externalId: `${target.state}|${target.normalizedModel}|${target.vehicleYear}`,
          observedAt: new Date().toISOString(),
          payload: JSON.stringify({
            state: target.state,
            normalizedModel: target.normalizedModel,
            vehicleYear: target.vehicleYear,
            listIds: [...ads.keys()].map(String),
          }),
        });
        await publishEvents(events, config.redisUrl!, config.redisStreamKey);
      }
    }

    await sleep(config.pauseMs);
  }

  log.info("═══ Resumo da busca OLX ═══", {
    alvosOk: ok,
    alvosFalhos: failed,
    alvosPulados: skipped,
    anunciosPublicados: config.dryRun ? 0 : published,
    anunciosEncontrados: published,
    requisicoes: stats.requests,
    mbBaixados: (stats.bytes / 1024 / 1024).toFixed(1),
    dryRun: config.dryRun,
  });
  if (failed > 0) {
    log.warn(`${failed} alvo(s) falharam: vale conferir a taxa de bloqueio (403) e o proxy.`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    log.error("Erro fatal na busca da OLX", { error: (error as Error).message });
    process.exit(1);
  });
