// ============================================================
// HTTP Client para as APIs da Webmotors
// ============================================================

import { gotScraping } from "got-scraping";
import { log } from "../utils/logger.js";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;
const RATE_LIMIT_DELAY_MS = 30_000; // 30s base para 429/403 — multiplied by attempt

interface ClientOptions {
  proxyUrl?: string;
}

/**
 * Faz uma requisição GET à API da Webmotors com:
 * - Headers realistas de navegador
 * - Proxy residencial (se configurado)
 * - Retry com backoff inteligente:
 *     - 429/403 (rate-limit): espera longa (30s × tentativa)
 *     - Outros erros: backoff padrão (2s × tentativa)
 * - Parse automático de JSON
 */
export async function fetchWebmotorsApi<T>(
  url: string,
  options: ClientOptions = {}
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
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
        proxyUrl: options.proxyUrl || undefined,
        responseType: "json",
        timeout: {
          request: 30_000,
        },
        retry: {
          limit: 0, // Gerenciamos retry manualmente
        },
      });

      if (response.statusCode === 429 || response.statusCode === 403) {
        // Rate-limit ou bloqueio anti-bot — backoff longo
        const rateLimitDelay = RATE_LIMIT_DELAY_MS * attempt;
        const isLast = attempt === MAX_RETRIES;

        if (!isLast) {
          log.warn(
            `HTTP ${response.statusCode} (rate-limit/bloqueio), aguardando ${rateLimitDelay / 1000}s antes de retry`,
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
      const delay = RETRY_DELAY_MS * attempt;

      if (!isLast) {
        log.warn(`Tentativa ${attempt}/${MAX_RETRIES} falhou, retry em ${delay}ms`, {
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
