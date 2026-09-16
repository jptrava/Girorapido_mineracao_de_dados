// ============================================================
// API de Listagem — paginação da busca de veículos
// ============================================================

import { fetchWebmotorsApi, getNextProxy } from "./webmotors-client.js";
import { log } from "../utils/logger.js";
import type {
  ScraperInput,
  WebmotorsSearchResponse,
  WebmotorsSearchResult,
} from "../types.js";

const ITEMS_PER_PAGE = 47;
const BASE_URL = "https://www.webmotors.com.br/api/search/car";

/**
 * Constrói os query params da API de listagem.
 */
function buildSearchParams(config: ScraperInput, page: number): string {
  const state = config.state ? config.state.toLowerCase() : "estoque";

  // Monta a URL interna que a API espera
  let innerUrl = `https://www.webmotors.com.br/carros-usados/${state}?tipoveiculo=carros-usados`;

  if (config.state) {
    // Mapear sigla para nome completo do estado para o param estadocidade
    innerUrl += `&estadocidade=${encodeURIComponent(getStateName(config.state))}`;
  }

  innerUrl += `&page=${page}`;
  innerUrl += `&precoate=${config.maxPrice}`;

  if (config.minPrice) {
    innerUrl += `&precodesde=${config.minPrice}`;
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
 * Coleta todos os veículos da API de listagem, paginando automaticamente.
 * Retorna o array completo de SearchResults.
 */
export async function fetchAllListings(
  config: ScraperInput
): Promise<WebmotorsSearchResult[]> {
  const allResults: WebmotorsSearchResult[] = [];
  let page = 1;
  let totalCount = 0;
  let totalPages = 1;

  log.info("Iniciando coleta da API de listagem", {
    state: config.state || "Brasil",
    maxPrice: config.maxPrice,
    sellerType: config.sellerType,
  });

  while (page <= totalPages) {
    const url = buildSearchParams(config, page);
    const proxyUrl = getNextProxy(config.proxyUrls);

    log.info(`Buscando página ${page}/${totalPages}`, { url: url.substring(0, 120) });

    const response = await fetchWebmotorsApi<WebmotorsSearchResponse>(url, {
      proxyUrl,
    });

    if (page === 1) {
      totalCount = response.Count;
      totalPages = Math.ceil(totalCount / ITEMS_PER_PAGE);
      log.info(`Total de veículos encontrados: ${totalCount} em ${totalPages} páginas`);
    }

    const items = response.SearchResults || [];
    allResults.push(...items);

    log.progress(allResults.length, totalCount, "Veículos coletados");

    // Verificar limite de itens
    if (config.maxItems && allResults.length >= config.maxItems) {
      log.info(`Limite de ${config.maxItems} itens atingido, parando paginação`);
      break;
    }

    page++;

    // Pequeno delay entre páginas para não sobrecarregar
    if (page <= totalPages) {
      await new Promise((r) => setTimeout(r, 300));
    }
  }

  // Aplicar limite de itens se definido
  const results = config.maxItems
    ? allResults.slice(0, config.maxItems)
    : allResults;

  log.info(`Coleta de listagem concluída: ${results.length} veículos`);
  return results;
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
