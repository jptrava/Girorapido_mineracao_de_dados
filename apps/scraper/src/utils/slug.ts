// ============================================================
// Utilitário de Slug — construção de URLs da Webmotors
// ============================================================

import type { WebmotorsSearchResult } from "../types.js";

/**
 * Converte uma string para o formato de slug usado nas URLs da Webmotors.
 *
 * Exemplos:
 *   "2.0 16V TURBO DIESEL SPORT 4P 4X4 AUTOMÁTICO"
 *   → "20-16v-turbo-diesel-sport-4p-4x4-automatico"
 *
 *   "1.0 12V SCE FLEX ZEN MANUAL"
 *   → "10-12v-sce-flex-zen-manual"
 */
export function toWebmotorsSlug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // remove acentos
    .replace(/\./g, "") // remove pontos (1.0 → 10)
    .replace(/[^a-z0-9\s-]/g, "") // remove caracteres especiais
    .trim()
    .replace(/\s+/g, "-") // espaços → hifens
    .replace(/-+/g, "-"); // múltiplos hifens → um
}

/**
 * Constrói a URL da API de detalhe a partir dos dados do SearchResult.
 *
 * Padrão:
 *   /api/detail/car/{make}/{model}/{version-slug}/{ports}-portas/{yearFab}-{yearMod}/{uniqueId}
 *
 * Caso os anos sejam iguais (ex: 2023-2023), manda só um (ex: 2023).
 */
export function buildDetailApiUrl(item: WebmotorsSearchResult): string {
  const make = toWebmotorsSlug(item.Specification.Make.Value);
  const model = toWebmotorsSlug(item.Specification.Model.Value);
  const version = toWebmotorsSlug(item.Specification.Version.Value);
  const ports = item.Specification.NumberPorts;
  const yearFab = item.Specification.YearFabrication;
  const yearMod = Math.floor(item.Specification.YearModel);

  const yearPart =
    String(yearFab) === String(yearMod)
      ? String(yearFab)
      : `${yearFab}-${yearMod}`;

  return `https://www.webmotors.com.br/api/detail/car/${make}/${model}/${version}/${ports}-portas/${yearPart}/${item.UniqueId}`;
}

/**
 * Constrói a URL pública do anúncio (para o lojista abrir no dashboard).
 *
 * Padrão:
 *   /comprar/{make}/{model}/{version-slug}/{ports}-portas/{yearFab}-{yearMod}/{uniqueId}
 */
export function buildPublicUrl(item: WebmotorsSearchResult): string {
  const make = toWebmotorsSlug(item.Specification.Make.Value);
  const model = toWebmotorsSlug(item.Specification.Model.Value);
  const version = toWebmotorsSlug(item.Specification.Version.Value);
  const ports = item.Specification.NumberPorts;
  const yearFab = item.Specification.YearFabrication;
  const yearMod = Math.floor(item.Specification.YearModel);

  const yearPart =
    String(yearFab) === String(yearMod)
      ? String(yearFab)
      : `${yearFab}-${yearMod}`;

  return `https://www.webmotors.com.br/comprar/${make}/${model}/${version}/${ports}-portas/${yearPart}/${item.UniqueId}`;
}
