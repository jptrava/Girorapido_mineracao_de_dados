// ============================================================
// API de Listagem — paginação e contagem de veículos
// Suporta fatiamento dinâmico e tratamento elegante de profundidade
// ============================================================

import { fetchWebmotorsApi } from "./webmotors-client.js";
import { log } from "../utils/logger.js";
import type {
  ScraperInput,
  PriceSlice,
  WebmotorsSearchResponse,
  WebmotorsSearchResult,
} from "../types.js";

const ITEMS_PER_PAGE = 47;
const BASE_URL = "https://www.webmotors.com.br/api/search/car";

/**
 * Constrói os query params da API de listagem.
 */
export function buildSearchParams(
  config: ScraperInput,
  page: number,
  sliceOverride?: { minPrice?: number | null; maxPrice?: number }
): string {
  const state = config.state ? config.state.toLowerCase() : "estoque";
  const minPrice = sliceOverride?.minPrice !== undefined ? sliceOverride.minPrice : config.minPrice;
  const maxPrice = sliceOverride?.maxPrice !== undefined ? sliceOverride.maxPrice : config.maxPrice;

  // Monta a URL interna que a API espera
  let innerUrl = `https://www.webmotors.com.br/carros-usados/${state}?tipoveiculo=carros-usados`;

  if (config.state) {
    innerUrl += `&estadocidade=${encodeURIComponent(getStateName(config.state))}`;
  }

  innerUrl += `&page=${page}`;
  if (maxPrice !== null && maxPrice !== undefined) {
    innerUrl += `&precoate=${maxPrice}`;
  }

  // A API ignora `precodesde`; o parâmetro que filtra o mínimo é `precode`.
  if (minPrice !== null && minPrice !== undefined && minPrice > 0) {
    innerUrl += `&precode=${minPrice}`;
  }

  // Filtro de tipo de vendedor
  if (config.sellerType === "PJ") {
    innerUrl += `&anunciante=${encodeURIComponent("Concessionária|Loja")}`;
  } else if (config.sellerType === "PF") {
    innerUrl += `&anunciante=${encodeURIComponent("Pessoa Física")}`;
  }

  // Monta os params da API de busca
  const params = new URLSearchParams({
    url: innerUrl,
    displayPerPage: String(ITEMS_PER_PAGE),
    actualPage: String(page),
    showMenu: "true",
    showCount: "true",
    showBreadCrumb: "true",
    order: String(config.displayOrder),
    mediaZeroKm: "false",
  });

  return `${BASE_URL}?${params.toString()}`;
}

/**
 * Consulta rapidamente a contagem total de anúncios para um intervalo de preço.
 */
export async function fetchSliceCount(
  config: ScraperInput,
  minPrice: number,
  maxPrice: number
): Promise<number> {
  const url = buildSearchParams(config, 1, { minPrice, maxPrice });
  try {
    const response = await fetchWebmotorsApi<WebmotorsSearchResponse>(url, {
      proxyUrls: config.proxyUrls,
      slot: 0,
    });
    return response.Count || 0;
  } catch (error) {
    log.warn(`Não foi possível obter contagem para faixa R$ ${minPrice} a R$ ${maxPrice}`, {
      error: (error as Error).message,
    });
    return -1; // Desconhecido
  }
}

export interface SliceFetchResult {
  results: WebmotorsSearchResult[];
  /** false = a fatia não foi coletada por completo (falha de página ou teto de 10k). Não pode virar checkpoint. */
  complete: boolean;
}

/**
 * Coleta todos os veículos para uma fatia de preço específica.
 * Não aborta a varredura: marca a fatia como incompleta e segue.
 */
export async function fetchAllListingsForSlice(
  config: ScraperInput,
  slice: PriceSlice
): Promise<SliceFetchResult> {
  const allResults: WebmotorsSearchResult[] = [];
  let page = 1;
  let totalCount = 0;
  let totalPages = 1;
  let failedPages = 0;
  let consecutiveFailures = 0;
  let duplicatesSkipped = 0;
  const MAX_CONSECUTIVE_FAILURES = 3;
  const seenIds = new Set<number>();

  log.info(`═══ Coletando fatia [${slice.label}] ═══`);

  while (page <= totalPages) {
    // Se estivermos perto do limite de 10k do Elasticsearch (~212 páginas * 47 = 9.964 itens)
    if (page * ITEMS_PER_PAGE > 10000) {
      log.warn(
        `Limite de paginação da Webmotors atingido nesta fatia (~10k itens). ` +
        `Coletados ${allResults.length} de ${totalCount}. Avançando para o próximo lote.`
      );
      break;
    }

    const url = buildSearchParams(config, page, {
      minPrice: slice.minPrice,
      maxPrice: slice.maxPrice,
    });

    try {
      const response = await fetchWebmotorsApi<WebmotorsSearchResponse>(url, {
        proxyUrls: config.proxyUrls,
        slot: 0,
      });

      if (page === 1) {
        totalCount = response.Count || 0;
        if (totalCount === 0) {
          log.info(`Fatia [${slice.label}] sem veículos cadastrados.`);
          return { results: [], complete: true };
        }
        totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
        log.info(`Fatia [${slice.label}]: ${totalCount} veículos em ${totalPages} páginas.`);
      }

      const items = response.SearchResults || [];
      const newItems = items.filter((item) => {
        if (seenIds.has(item.UniqueId)) {
          duplicatesSkipped++;
          return false;
        }
        seenIds.add(item.UniqueId);
        return true;
      });

      allResults.push(...newItems);
      consecutiveFailures = 0;

      log.progress(allResults.length, totalCount, `Fatia [${slice.id}]`);
    } catch (error) {
      const err = error as Error;
      failedPages++;
      consecutiveFailures++;

      // Se falhar a partir da página 200, é quase certamente o limite de profundidade
      if (page >= 200) {
        log.warn(
          `Página ${page} falhou próxima ao limite de 10k da Webmotors. Finalizando fatia [${slice.id}] com ${allResults.length} anúncios.`,
          { error: err.message }
        );
        break;
      }

      if (page === 1) {
        log.error(`Falha na página 1 da fatia [${slice.id}] — fatia fica pendente`, { error: err.message });
        return { results: [], complete: false };
      }

      log.warn(`Página ${page}/${totalPages} da fatia [${slice.id}] falhou, pulando`, {
        error: err.message,
        falhasConsecutivas: consecutiveFailures,
      });

      if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
        log.error(`${MAX_CONSECUTIVE_FAILURES} falhas consecutivas na fatia [${slice.id}], avançando com os ${allResults.length} veículos coletados.`);
        break;
      }
    }

    if (config.maxItems && allResults.length >= config.maxItems) {
      log.info(`Limite de ${config.maxItems} itens atingido na fatia`);
      break;
    }

    page++;
    if (page <= totalPages) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // Completa só se percorreu todas as páginas sem falha. Parada por teto, falha ou maxItems deixa page <= totalPages.
  const complete = failedPages === 0 && page > totalPages;

  log.info(`Fatia [${slice.label}] finalizada com ${allResults.length} veículos coletados.`, {
    duplicatasIgnoradas: duplicatesSkipped,
    paginasComFalha: failedPages,
    completa: complete,
  });

  return { results: allResults, complete };
}

/**
 * Coleta tradicional (retrocompatível) caso chamado sem fatias.
 */
export async function fetchAllListings(
  config: ScraperInput
): Promise<WebmotorsSearchResult[]> {
  const dummySlice: PriceSlice = {
    id: `${config.minPrice ?? 0}-${config.maxPrice}`,
    minPrice: config.minPrice ?? 0,
    maxPrice: config.maxPrice,
    label: `R$ ${config.minPrice ?? 0} a R$ ${config.maxPrice}`,
  };
  return (await fetchAllListingsForSlice(config, dummySlice)).results;
}

/**
 * Mapeia sigla do estado para nome completo (para o param estadocidade).
 */
function getStateName(abbr: string): string {
  const map: Record<string, string> = {
    AC: "Acre",
    AL: "Alagoas",
    AP: "Amapá",
    AM: "Amazonas",
    BA: "Bahia",
    CE: "Ceará",
    DF: "Distrito Federal",
    ES: "Espírito Santo",
    GO: "Goiás",
    MA: "Maranhão",
    MT: "Mato Grosso",
    MS: "Mato Grosso do Sul",
    MG: "Minas Gerais",
    PA: "Pará",
    PB: "Paraíba",
    PR: "Paraná",
    PE: "Pernambuco",
    PI: "Piauí",
    RJ: "Rio de Janeiro",
    RN: "Rio Grande do Norte",
    RS: "Rio Grande do Sul",
    RO: "Rondônia",
    RR: "Roraima",
    SC: "Santa Catarina",
    SP: "São Paulo",
    SE: "Sergipe",
    TO: "Tocantins",
  };
  return map[abbr.toUpperCase()] || abbr;
}
