// ============================================================
// Verificador de Status de URL de Anúncio
// ============================================================

import { gotScraping } from "got-scraping";
import type { IncomingHttpHeaders } from "node:http";
import { log } from "../utils/logger.js";
import {
  resolveProxy,
  rotateStickySession,
  isStickyTemplate,
} from "../api/webmotors-client.js";
import { getWorkerConnection, dropWorkerConnection, pinHttp1 } from "../api/proxy-connection.js";

export type CheckStatus = "ACTIVE" | "SOLD" | "ERROR";

/**
 * Lê só o status e os headers e fecha a conexão antes do corpo. A página de anúncio da OLX tem ~800 KB sem
 * compressão e o "removido" vem pelo status (410), então baixar o corpo seria pagar proxy à toa.
 */
export function fetchStatusOnly(
  options: Parameters<typeof gotScraping.stream>[0]
): Promise<{ statusCode: number; headers: IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const stream = gotScraping.stream(options);
    let answered = false;
    stream.on("response", (response: { statusCode: number; headers: IncomingHttpHeaders }) => {
      answered = true;
      resolve({ statusCode: response.statusCode, headers: response.headers });
      stream.destroy();
    });
    // destroy() dispara erro depois da resposta: só importa se veio antes dela.
    stream.on("error", (error: Error) => {
      if (!answered) reject(error);
    });
  });
}

/** Anúncio da OLX (particulares): a checagem é a própria página, lida só até o status. */
const isOlxUrl = (url: string): boolean => {
  try {
    return new URL(url).hostname.endsWith("olx.com.br");
  } catch {
    return false;
  }
};

export interface CheckResult {
  status: CheckStatus;
  statusCode?: number;
  location?: string;
  reason?: string;
}

export interface VerifyUrlOptions {
  proxyUrl?: string;
  proxyUrls?: string[];
  slot?: number | string;
  timeoutMs?: number;
}

/**
 * Verifica se a URL do anúncio ainda está ativa ou se foi removida/vendida.
 *
 * Utiliza got-scraping para simular assinaturas de navegador e contornar proteções
 * anti-bot (Cloudflare/Akamai). Resiliente a bloqueios 403/429 com rotação de sessão proxy.
 *
 * Regras:
 * - HTTP 200: ACTIVE (anúncio ainda no ar)
 * - HTTP 404 / 410: SOLD (página não existe mais)
 * - HTTP 301 / 302 / 307 / 308: Inspeciona Location.
 *     Se redirecionar para fora da página do veículo (ex: catálogo de busca /carros/estoque
 *     ou página inicial), significa que o anúncio foi desativado -> SOLD.
 * - HTTP 403 / 429 / 5xx / Timeout: ERROR (bloqueio temporário ou erro de rede).
 *     Não altera status para evitar falsos positivos.
 */
export async function verifyListingUrl(
  url: string,
  options: VerifyUrlOptions = {}
): Promise<CheckResult> {
  const timeout = options.timeoutMs ?? 15_000;
  const hasProxyPool = !!(options.proxyUrls && options.proxyUrls.length > 0);
  const maxAttempts = (hasProxyPool || options.proxyUrl) ? 3 : 1;

  // Para Webmotors: a página pública HTML (/comprar/...) sempre retorna 200 via S3 SPA.
  // A API de detalhe (/api/detail/car/...) é o endpoint canônico que retorna 200 se ativo ou 404 se expirado/vendido.
  const isWebmotorsPublic = url.includes("webmotors.com.br/comprar/");
  const targetUrl = isWebmotorsPublic
    ? url.replace("/comprar/", "/api/detail/car/")
    : url;

  const headers = isWebmotorsPublic
    ? {
        accept: "application/json",
        // Sem isso a Webmotors devolve o JSON cru (~7,5 KB em vez de ~2,5 KB), e o proxy cobra por byte.
        "accept-encoding": "gzip, deflate, br",
        "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        referer: "https://www.webmotors.com.br/",
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-origin",
      }
    : {
        accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "accept-encoding": "gzip, deflate, br",
        "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        referer: isOlxUrl(url) ? "https://www.olx.com.br/" : "https://www.webmotors.com.br/",
        "sec-fetch-dest": "document",
        "sec-fetch-mode": "navigate",
        "sec-fetch-site": "same-origin",
        "sec-fetch-user": "?1",
        "upgrade-insecure-requests": "1",
      };

  let lastResult: CheckResult | null = null;
  const slotKey = options.slot !== undefined ? options.slot : "main";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const currentProxy = hasProxyPool
      ? resolveProxy(options.proxyUrls!, options.slot)
      : options.proxyUrl;

    // Com proxy: túnel persistente do worker, reaproveitado entre anúncios (economiza o handshake).
    const connection = currentProxy ? getWorkerConnection(slotKey, currentProxy) : undefined;
    if (connection) {
      pinHttp1(targetUrl);
    }

    try {
      const requestOptions = {
        url: targetUrl,
        method: "GET" as const,
        followRedirect: false,
        throwHttpErrors: false,
        headers,
        ...(connection
          ? {
              agent: { https: connection.agent },
              http2: false,
              context: { sessionData: connection.sessionData },
            }
          : {}),
        timeout: {
          request: timeout,
        },
        retry: {
          limit: 0,
        },
      };
      const response = isOlxUrl(url)
        ? await fetchStatusOnly(requestOptions)
        : await gotScraping(requestOptions);

      const statusCode = response.statusCode;

      // Detecção explícita de cota/saldo esgotado no ThorData
      if (statusCode === 407 || statusCode === 402) {
        log.error(
          `🚨 Falha no provedor de proxy (ThorData) — HTTP ${statusCode}. ` +
          `Provável esgotamento de saldo de megabytes ou credenciais inválidas.`
        );
        return {
          status: "ERROR",
          statusCode,
          reason: `Cota de dados/saldo do proxy esgotada (HTTP ${statusCode})`,
        };
      }

      // 1. Sucesso direto: anúncio ativo
      if (statusCode === 200) {
        return { status: "ACTIVE", statusCode };
      }

      // 2. Anúncio não encontrado ou expirado
      if (statusCode === 404 || statusCode === 410) {
        return {
          status: "SOLD",
          statusCode,
          reason: `HTTP ${statusCode} (Página removida)`,
        };
      }

      // 3. Redirecionamento (comum em anúncios expirados na Webmotors/OLX)
      if (
        statusCode === 301 ||
        statusCode === 302 ||
        statusCode === 307 ||
        statusCode === 308
      ) {
        const location = (response.headers.location as string) || "";
        const isRedirectAway = checkIfRedirectIsAway(url, location);

        if (isRedirectAway) {
          return {
            status: "SOLD",
            statusCode,
            location,
            reason: `Redirecionado para fora do anúncio: ${location.substring(0, 80)}`,
          };
        }

        // Se for apenas redirecionamento para HTTPS ou barra final do mesmo anúncio
        return { status: "ACTIVE", statusCode, location };
      }

      // 4. Bloqueios ou erros temporários (403 / 429)
      if (statusCode === 403 || statusCode === 429) {
        // IP bloqueado: a próxima tentativa sai por túnel novo.
        dropWorkerConnection(slotKey);
        if (isStickyTemplate(options.proxyUrls)) {
          const nextGen = rotateStickySession(slotKey);
          log.warn(
            `Worker [${slotKey}]: HTTP ${statusCode} recebido no verificador, rotacionando sessão proxy para geração ${nextGen}`
          );
        }

        const isLast = attempt === maxAttempts;
        lastResult = {
          status: "ERROR",
          statusCode,
          reason: `Rate limit ou bloqueio temporário (HTTP ${statusCode})`,
        };

        if (!isLast) {
          const delay = Math.floor(1500 + Math.random() * 1500);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }

        return lastResult;
      }

      if (statusCode >= 500) {
        const isLast = attempt === maxAttempts;
        lastResult = {
          status: "ERROR",
          statusCode,
          reason: `Erro interno do servidor remoto (HTTP ${statusCode})`,
        };
        if (!isLast) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          continue;
        }
        return lastResult;
      }

      return {
        status: "ERROR",
        statusCode,
        reason: `Status inesperado HTTP ${statusCode}`,
      };
    } catch (error) {
      const err = error as Error;
      dropWorkerConnection(slotKey);
      if (isStickyTemplate(options.proxyUrls)) {
        rotateStickySession(slotKey);
      }
      lastResult = {
        status: "ERROR",
        reason: `Falha de rede/timeout: ${err.message}`,
      };
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }
  }

  return lastResult ?? { status: "ERROR", reason: "Falha após tentativas" };
}

/**
 * Verifica a URL e, se der SOLD, confirma com uma 2ª requisição após `confirmDelayMs`.
 * Um 404 isolado (instabilidade do portal) não vira venda: só SOLD nas duas tentativas conta.
 */
export async function verifyWithConfirmation(
  url: string,
  options: VerifyUrlOptions = {},
  confirmDelayMs = 3000
): Promise<CheckResult> {
  const first = await verifyListingUrl(url, options);
  if (first.status !== "SOLD") {
    return first;
  }

  await new Promise((resolve) => setTimeout(resolve, confirmDelayMs));
  // 2ª tentativa decide: SOLD confirmado, ACTIVE (era instabilidade) ou ERROR (inconclusivo).
  return verifyListingUrl(url, options);
}

/**
 * Avalia se o redirecionamento indica saída do ar do anúncio.
 *
 * Ex: Se a URL original era /comprar/fiat/argo/.../12345 e redirecionar para:
 * - /carros/estoque -> Anúncio expirado/vendido (true)
 * - / -> Anúncio expirado/vendido (true)
 * - /comprar/fiat/argo/.../12345/ (mesmo anúncio com barra ou https) -> Ativo (false)
 */
function checkIfRedirectIsAway(originalUrl: string, targetLocation: string): boolean {
  if (!targetLocation) return true;

  // Redirecionamentos clássicos de expiração da Webmotors
  if (
    targetLocation.includes("/carros/estoque") ||
    targetLocation.includes("/estoque") ||
    targetLocation.includes("/busca") ||
    targetLocation.includes("/404")
  ) {
    return true;
  }

  // Tentar extrair o ID único do final da URL original
  const idMatch = originalUrl.match(/\/(\d+)\/?$/);
  if (idMatch && idMatch[1]) {
    const uniqueId = idMatch[1];
    // Se o destino NÃO contém o ID do anúncio, redirecionou para longe
    if (!targetLocation.includes(uniqueId)) {
      return true;
    }
  }

  // Redirecionamento para a raiz
  try {
    const parsedTarget = new URL(targetLocation, originalUrl);
    if (parsedTarget.pathname === "/" || parsedTarget.pathname === "") {
      return true;
    }
  } catch {
    // URL inválida de location
    return true;
  }

  return false;
}
