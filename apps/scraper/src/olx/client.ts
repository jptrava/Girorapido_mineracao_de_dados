// ============================================================
// Cliente HTTP da busca da OLX
// A OLX usa Cloudflare com bloqueio por IP: todo 403 = tentar de novo com outro IP
// (proxy rotativo). A página de busca vem inteira (~1,6 MB, a OLX não comprime).
// ============================================================

import { gotScraping } from "got-scraping";
import { log } from "../utils/logger.js";
import type { PrivateTarget } from "./db.js";
import { getWorkerConnection, dropWorkerConnection, pinHttp1 } from "../api/proxy-connection.js";
import { isStickyTemplate, resolveProxy, rotateStickySession, sleep } from "../api/webmotors-client.js";

/** Busca por texto: "<marca> <modelo> <ano>" em minúsculo, só particulares, na UF do alvo. */
export function buildSearchUrl(target: PrivateTarget, page: number): string {
  const q = encodeURIComponent(`${target.normalizedModel.toLowerCase()} ${target.vehicleYear}`);
  const offset = page > 1 ? `&o=${page}` : "";
  return `https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-${target.state.toLowerCase()}?q=${q}&f=p${offset}`;
}

/** Cota do proxy esgotada ou credencial inválida: não adianta tentar de novo, a execução para. */
export class ProxyQuotaError extends Error {}

export interface OlxFetchOptions {
  proxyUrls: string[];
  slot: string | number;
  maxAttempts: number;
  /** Contadores da execução (requisições e bytes baixados). */
  stats: { requests: number; bytes: number };
}

/**
 * Baixa o HTML de uma página de busca. Retorna null depois de `maxAttempts` bloqueios/erros.
 */
export async function fetchOlxPage(url: string, options: OlxFetchOptions): Promise<string | null> {
  const hasProxy = options.proxyUrls.length > 0;

  for (let attempt = 1; attempt <= options.maxAttempts; attempt++) {
    const proxyUrl = hasProxy ? resolveProxy(options.proxyUrls, options.slot) : undefined;
    const connection = proxyUrl ? getWorkerConnection(options.slot, proxyUrl) : undefined;
    if (connection) pinHttp1(url);

    options.stats.requests++;
    try {
      const response = await gotScraping({
        url,
        headers: { "accept-encoding": "gzip, deflate, br" },
        headerGeneratorOptions: {
          browsers: [{ name: "chrome", minVersion: 120 }],
          devices: ["desktop"],
          operatingSystems: ["windows"],
          locales: ["pt-BR"],
        },
        ...(connection
          ? { agent: { https: connection.agent }, http2: false, context: { sessionData: connection.sessionData } }
          : {}),
        throwHttpErrors: false,
        timeout: { request: 30_000 },
        retry: { limit: 0 },
      });
      options.stats.bytes += response.rawBody?.length ?? 0;

      if (response.statusCode === 407 || response.statusCode === 402) {
        throw new ProxyQuotaError(`Proxy respondeu HTTP ${response.statusCode}: saldo esgotado ou credenciais inválidas`);
      }
      if (response.statusCode === 200) {
        return response.body;
      }

      // 403 (Cloudflare) e 429: IP bloqueado. Próxima tentativa sai por outro.
      dropWorkerConnection(options.slot);
      if (isStickyTemplate(options.proxyUrls)) rotateStickySession(options.slot);
      log.warn(`OLX HTTP ${response.statusCode}; tentativa ${attempt}/${options.maxAttempts}`);
    } catch (error) {
      if (error instanceof ProxyQuotaError) throw error;
      dropWorkerConnection(options.slot);
      log.warn(`OLX falha de rede (${(error as Error).message}); tentativa ${attempt}/${options.maxAttempts}`);
    }

    if (attempt < options.maxAttempts) await sleep(Math.floor(1500 + Math.random() * 1000));
  }
  return null;
}
