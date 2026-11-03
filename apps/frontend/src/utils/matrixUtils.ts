import type { RankingRowKey } from '../types';

export type QuadrantFilter = 'all' | 'high-fast' | 'low-fast' | 'high-slow' | 'low-slow';

export interface QuadrantConfig {
  id: QuadrantFilter;
  label: string;
  shortLabel: string;
}

export const QUADRANTS: Record<Exclude<QuadrantFilter, 'all'>, QuadrantConfig> = {
  'high-fast': {
    id: 'high-fast',
    label: 'Giro Rápido · Alto Valor',
    shortLabel: 'Giro Rápido / Alto Valor',
  },
  'low-fast': {
    id: 'low-fast',
    label: 'Giro Rápido · Baixo Valor',
    shortLabel: 'Giro Rápido / Baixo Valor',
  },
  'high-slow': {
    id: 'high-slow',
    label: 'Giro Lento · Alto Valor',
    shortLabel: 'Giro Lento / Alto Valor',
  },
  'low-slow': {
    id: 'low-slow',
    label: 'Giro Lento · Baixo Valor',
    shortLabel: 'Giro Lento / Baixo Valor',
  },
};

/** Chave estável de uma linha do ranking (React key, hover sincronizado tabela ↔ matriz). */
export function rowKey(row: RankingRowKey): string {
  return `${row.normalizedModel}|${row.vehicleYear}`;
}

/** Rótulo da linha: "VOLKSWAGEN GOL 2017", ou só o modelo no nível "todos os anos" (ano 0). */
export function rowLabel(row: RankingRowKey): string {
  return row.vehicleYear ? `${row.normalizedModel} ${row.vehicleYear}` : row.normalizedModel;
}

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatShortBRL(value: number): string {
  if (value >= 1000000) return `R$ ${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `R$ ${Math.round(value / 1000)}k`;
  return `R$ ${value}`;
}

export function resolveQuadrant(
  days: number,
  price: number,
  avgDays: number,
  avgPrice: number
): Exclude<QuadrantFilter, 'all'> {
  const isFast = days <= avgDays;
  const isHigh = price >= avgPrice;
  if (isHigh && isFast) return 'high-fast';
  if (!isHigh && isFast) return 'low-fast';
  if (isHigh && !isFast) return 'high-slow';
  return 'low-slow';
}
