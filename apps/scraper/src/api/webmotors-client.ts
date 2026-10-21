// ============================================================
// HTTP Client para as APIs da Webmotors
// Resiliente a bloqueios HTTP 403 / 429 com rotação Tor/Proxy
// e detecção precoce de esgotamento de cota de megabytes (HTTP 407/402)
// ============================================================

import { gotScraping } from "got-scraping";
import { log } from "../utils/logger.js";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;
const RATE_LIMIT_DELAY_MS = 30_000; // 30s base para 429/403 sem proxy

export interface ClientOptions {
  proxyUrl?: string;
  proxyUrls?: string[];
  forceCloseConnection?: boolean;
}

export class WebmotorsHttpError extends Error {
  statusCode?: number;
  url: string;

  constructor(message: string, statusCode?: number, url: string = "") {
    super(message);
    this.name = "WebmotorsHttpError";
    this.statusCode = statusCode;
    this.url = url;
  }
}

/**
 * Faz uma requisição GET à API da Webmotors com:
 * - Headers realistas de navegador (compatíveis com HTTP/2)
 * - Proxy residencial / Tor com rotação por tentativa
 * - Cooldown de 1.5s a 3.0s para garantir novo circuito de saída no Tor
 * - Detecção explícita de fim de saldo/cota do provedor de proxy (HTTP 407 / 402)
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

    const headers: Record<string, string> = {
      accept: "application/json",
      "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
      referer: "https://www.webmotors.com.br/",
      "sec-fetch-dest": "empty",
      "sec-fetch-mode": "cors",
      "sec-fetch-site": "same-origin",
    };

    try {
      const response = await gotScraping({
        url,
        method: "GET",
        headers,
        proxyUrl: currentProxy || undefined,
        responseType: "json",
        timeout: {
          request: 30_000,
        },
        retry: {
          limit: 0,
        },
      });

      // Detecção de cota esgotada no provedor de proxy (ThorData)
      if (response.statusCode === 407 || response.statusCode === 402) {
        log.error(
          `🚨 Falha no provedor de proxy (ThorData) — HTTP ${response.statusCode}. ` +
          `Provável esgotamento de saldo de megabytes ou credenciais inválidas.`
        );
        throw new WebmotorsHttpError(
          `Cota de dados/saldo do proxy esgotada (HTTP ${response.statusCode})`,
          response.statusCode,
          url
        );
      }

      if (response.statusCode === 429 || response.statusCode === 403) {
        // Delay com jitter para dar tempo ao Tor/proxy de criar novo circuito
        const rateLimitDelay = hasProxyPool
          ? Math.floor(1500 + Math.random() * 1500) // 1.5s a 3.0s
          : RATE_LIMIT_DELAY_MS * attempt;

        const isLast = attempt === MAX_RETRIES;

        if (!isLast) {
          log.warn(
            hasProxyPool
              ? `HTTP ${response.statusCode} (bloqueio no proxy/Tor), rotacionando IP em ${rateLimitDelay}ms`
              : `HTTP ${response.statusCode} (rate-limit sem proxy), aguardando ${rateLimitDelay / 1000}s antes de retry`,
            { tentativa: `${attempt}/${MAX_RETRIES}`, url: url.substring(0, 100) }
          );
          await sleep(rateLimitDelay);
          continue;
        }

        throw new WebmotorsHttpError(
          `Rate-limit persistente HTTP ${response.statusCode} para ${url.substring(0, 100)}`,
          response.statusCode,
          url
        );
      }

      if (response.statusCode !== 200) {
        throw new WebmotorsHttpError(
          `HTTP ${response.statusCode} para ${url.substring(0, 100)}`,
          response.statusCode,
          url
        );
      }

      return response.body as T;
    } catch (error) {
      lastError = error as Error;

      // Se for erro direto de cota esgotada (HTTP 407/402), não adianta retentar 3x
      if (
        lastError.message.includes("407") ||
        lastError.message.includes("402") ||
        lastError.message.includes("Cota de dados")
      ) {
        throw lastError;
      }

      const isLast = attempt === MAX_RETRIES;
      const delay = hasProxyPool
        ? Math.floor(1500 + Math.random() * 1000)
        : RETRY_DELAY_MS * attempt;

      if (!isLast) {
        log.warn(`Tentativa ${attempt}/${MAX_RETRIES} falhou (${lastError.message}), rotacionando em ${delay}ms`, {
          url: url.substring(0, 100),
        });
        await sleep(delay);
      }
    }
  }

  throw new WebmotorsHttpError(
    `Falha após ${MAX_RETRIES} tentativas: ${lastError?.message}`,
    (lastError as WebmotorsHttpError)?.statusCode,
    url
  );
}

/**
 * Seleciona um proxy da lista (round-robin simples).
 */
let proxyIndex = 0;

export function getNextProxy(proxyUrls: string[]): string | undefined {
  if (!proxyUrls || proxyUrls.length === 0) return undefined;
  const proxy = proxyUrls[proxyIndex % proxyUrls.length];
  proxyIndex++;
  return proxy;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
