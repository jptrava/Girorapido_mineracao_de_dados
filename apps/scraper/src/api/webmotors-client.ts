// ============================================================
// HTTP Client para as APIs da Webmotors
// ============================================================

import { gotScraping } from "got-scraping";
import { log } from "../utils/logger.js";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;
const RATE_LIMIT_DELAY_MS = 30_000; // 30s base para 429/403 — multiplied by attempt

export interface ClientOptions {
  proxyUrl?: string;
  proxyUrls?: string[];
}

/**
 * Faz uma requisição GET à API da Webmotors com:
 * - Headers realistas de navegador
 * - Proxy residencial com rotação por tentativa (se configurado)
 * - Retry inteligente:
 *     - Com proxy: rotação imediata e delay curto (~800ms) em 429/403/erros
 *     - Sem proxy: backoff longo (30s base) para rate-limit
 * - Parse automático de JSON
 */
export async function fetchWebmotorsApi<T>(
  url: string,
  options: ClientOptions = {}
): Promise<T> {
  let lastError: Error | null = null;
  const hasProxyPool = !!(options.proxyUrls && options.proxyUrls.length > 0);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    // Rotaciona para um novo proxy a cada tentativa se uma lista foi fornecida
    const currentProxy = hasProxyPool
      ? getNextProxy(options.proxyUrls!)
      : options.proxyUrl;

    try {
      const response = await gotScraping({
        url,
        method: "GET",
        headers: {
          accept: "application/json",
          "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
          referer: "https://www.webmotors.com.br/",
          "sec-fetch-dest": "empty",
          "sec-fetch-mode": "cors",
          "sec-fetch-site": "same-origin",
        },
        proxyUrl: currentProxy || undefined,
        responseType: "json",
        timeout: {
          request: 30_000,
        },
        retry: {
          limit: 0, // Gerenciamos retry manualmente
        },
      });

      if (response.statusCode === 429 || response.statusCode === 403) {
        // Se temos proxies, não precisamos esperar 30s/60s: rotacionamos para o próximo proxy rapidamente
        const rateLimitDelay = hasProxyPool ? 800 : RATE_LIMIT_DELAY_MS * attempt;
        const isLast = attempt === MAX_RETRIES;

        if (!isLast) {
          log.warn(
            hasProxyPool
              ? `HTTP ${response.statusCode} (bloqueio no proxy), rotacionando proxy e tentando em ${rateLimitDelay}ms`
              : `HTTP ${response.statusCode} (rate-limit sem proxy), aguardando ${rateLimitDelay / 1000}s antes de retry`,
            { tentativa: `${attempt}/${MAX_RETRIES}`, url: url.substring(0, 100) }
          );
          await sleep(rateLimitDelay);
          continue;
        }

        throw new Error(
          `Rate-limit persistente HTTP ${response.statusCode} para ${url.substring(0, 100)}`
        );
      }

      if (response.statusCode !== 200) {
        throw new Error(
          `HTTP ${response.statusCode} para ${url.substring(0, 100)}`
        );
      }

      return response.body as T;
    } catch (error) {
      lastError = error as Error;
      const isLast = attempt === MAX_RETRIES;
      const delay = hasProxyPool ? 800 : RETRY_DELAY_MS * attempt;

      if (!isLast) {
        log.warn(`Tentativa ${attempt}/${MAX_RETRIES} falhou, rotacionando e tentando em ${delay}ms`, {
          url: url.substring(0, 100),
          error: lastError.message,
        });
        await sleep(delay);
      }
    }
  }

  throw new Error(
    `Falha após ${MAX_RETRIES} tentativas: ${lastError?.message}`
  );
}


/**
 * Seleciona um proxy aleatório da lista (round-robin simples).
 */
let proxyIndex = 0;

export function getNextProxy(proxyUrls: string[]): string | undefined {
  if (proxyUrls.length === 0) return undefined;
  const proxy = proxyUrls[proxyIndex % proxyUrls.length];
  proxyIndex++;
  return proxy;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
