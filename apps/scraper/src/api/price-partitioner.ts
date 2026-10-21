// ============================================================
// Particionador de Fatias de Preço — Giro Rápido
// Gera fatias 100% dinâmicas baseadas no input.json / Apify
// ============================================================

import type { PriceSlice, SliceGenerationOptions } from "../types.js";
import { log } from "../utils/logger.js";

/**
 * Gera fatias de preço dinâmicas cobrindo do minPrice ao maxPrice.
 * Nenhum valor de faixa é fixo ou estático.
 *
 * Exemplo: minPrice: 0, maxPrice: 170000, step: 5000
 * -> [0..30000], [30001..35000], [35001..40000] ... [165001..170000]
 */
export function generateDynamicPriceSlices(
  options: SliceGenerationOptions
): PriceSlice[] {
  const min = Math.max(0, options.minPrice ?? 0);
  const max = options.maxPrice;
  const step = options.defaultStep && options.defaultStep > 0 ? options.defaultStep : 5000;

  if (max <= min) {
    throw new Error(`maxPrice (${max}) deve ser maior que minPrice (${min})`);
  }

  const slices: PriceSlice[] = [];

  // Primeiro lote inicial: se começar do zero, podemos ir até 30k ou até o step se for maior
  let currentMin = min;
  const initialJump = min === 0 ? Math.min(30000, max) : Math.min(min + step, max);
  let currentMax = initialJump;

  slices.push({
    id: `${currentMin}-${currentMax}`,
    minPrice: currentMin,
    maxPrice: currentMax,
    label: `R$ ${currentMin.toLocaleString("pt-BR")} a R$ ${currentMax.toLocaleString("pt-BR")}`,
  });

  currentMin = currentMax + 1;

  while (currentMin <= max) {
    currentMax = Math.min(currentMin + step - 1, max);
    slices.push({
      id: `${currentMin}-${currentMax}`,
      minPrice: currentMin,
      maxPrice: currentMax,
      label: `R$ ${currentMin.toLocaleString("pt-BR")} a R$ ${currentMax.toLocaleString("pt-BR")}`,
    });
    currentMin = currentMax + 1;
  }

  log.info(`Particionamento gerado: ${slices.length} fatias de R$ ${min} até R$ ${max}`);
  return slices;
}

/**
 * Subdivide uma fatia de preço ao meio (bisseção recursiva).
 * Usado caso a contagem da Webmotors exceda 9.000 anúncios.
 */
export function subdivideSlice(slice: PriceSlice): [PriceSlice, PriceSlice] {
  const mid = Math.floor((slice.minPrice + slice.maxPrice) / 2);
  const first: PriceSlice = {
    id: `${slice.minPrice}-${mid}`,
    minPrice: slice.minPrice,
    maxPrice: mid,
    label: `R$ ${slice.minPrice.toLocaleString("pt-BR")} a R$ ${mid.toLocaleString("pt-BR")}`,
  };
  const second: PriceSlice = {
    id: `${mid + 1}-${slice.maxPrice}`,
    minPrice: mid + 1,
    maxPrice: slice.maxPrice,
    label: `R$ ${(mid + 1).toLocaleString("pt-BR")} a R$ ${slice.maxPrice.toLocaleString("pt-BR")}`,
  };
  return [first, second];
}

/**
 * Filtra fatias existentes caso o usuário tenha passado filtros manuais
 * como fromPrice, toPrice ou singleSlice.
 */
export function filterSlices(
  slices: PriceSlice[],
  filter?: {
    fromPrice?: number;
    toPrice?: number;
    singleSlice?: string;
  }
): PriceSlice[] {
  if (!filter) return slices;

  let filtered = [...slices];

  if (filter.singleSlice) {
    const found = filtered.filter(
      (s) => s.id === filter.singleSlice || s.label.includes(filter.singleSlice!)
    );
    if (found.length > 0) return found;
    log.warn(`Fatia "${filter.singleSlice}" não encontrada, usando lista completa`);
  }

  if (filter.fromPrice !== undefined && filter.fromPrice !== null) {
    filtered = filtered.filter((s) => s.maxPrice >= filter.fromPrice!);
  }

  if (filter.toPrice !== undefined && filter.toPrice !== null) {
    filtered = filtered.filter((s) => s.minPrice <= filter.toPrice!);
  }

  return filtered;
}
