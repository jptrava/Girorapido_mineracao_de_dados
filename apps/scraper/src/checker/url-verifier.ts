// ============================================================
// Verificador de Status de URL de Anúncio
// ============================================================

import { gotScraping } from "got-scraping";
import { log } from "../utils/logger.js";

export type CheckStatus = "ACTIVE" | "SOLD" | "ERROR";

export interface CheckResult {
  status: CheckStatus;
  statusCode?: number;
  location?: string;
  reason?: string;
}

export interface VerifyUrlOptions {
  proxyUrl?: string;
  timeoutMs?: number;
}

/**
 * Verifica se a URL do anúncio ainda está ativa ou se foi removida/vendida.
 *
 * Utiliza got-scraping para simular assinaturas de navegador e contornar proteções
 * anti-bot (Cloudflare/Akamai).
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

  // Para Webmotors: a página pública HTML (/comprar/...) sempre retorna 200 via S3 SPA.
  // A API de detalhe (/api/detail/car/...) é o endpoint canônico que retorna 200 se ativo ou 404 se expirado/vendido.
  const isWebmotorsPublic = url.includes("webmotors.com.br/comprar/");
  const targetUrl = isWebmotorsPublic
    ? url.replace("/comprar/", "/api/detail/car/")
    : url;

  const headers = isWebmotorsPublic
    ? {
        accept: "application/json",
        "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        referer: "https://www.webmotors.com.br/",
        "sec-fetch-dest": "empty",
        "sec-fetch-mode": "cors",
        "sec-fetch-site": "same-origin",
      }
    : {
        accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "accept-language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",
        referer: "https://www.webmotors.com.br/",
        "sec-fetch-dest": "document",
        "sec-fetch-mode": "navigate",
        "sec-fetch-site": "same-origin",
        "sec-fetch-user": "?1",
        "upgrade-insecure-requests": "1",
      };

  try {
    const response = await gotScraping({
      url: targetUrl,
      method: "GET",
      followRedirect: false,
      throwHttpErrors: false,
      headers,
      proxyUrl: options.proxyUrl,
      timeout: {
        request: timeout,
      },
      retry: {
        limit: 0,
      },
    });

    const statusCode = response.statusCode;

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

    // 4. Bloqueios ou erros de servidor transitórios
    if (statusCode === 403 || statusCode === 429) {
      return {
        status: "ERROR",
        statusCode,
        reason: `Rate limit ou bloqueio temporário (HTTP ${statusCode})`,
      };
    }

    if (statusCode >= 500) {
      return {
        status: "ERROR",
        statusCode,
        reason: `Erro interno do servidor remoto (HTTP ${statusCode})`,
      };
    }

    return {
      status: "ERROR",
      statusCode,
      reason: `Status inesperado HTTP ${statusCode}`,
    };
  } catch (error) {
    const err = error as Error;
    return {
      status: "ERROR",
      reason: `Falha de rede/timeout: ${err.message}`,
    };
  }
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
