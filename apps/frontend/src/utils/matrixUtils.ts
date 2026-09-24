import type { RankingItem } from '../types';

export type QuadrantFilter = 'all' | 'high-fast' | 'low-fast' | 'high-slow' | 'low-slow';

export interface QuadrantConfig {
  id: QuadrantFilter;
  label: string;
  shortLabel: string;
}

export const QUADRANTS: Record<Exclude<QuadrantFilter, 'all'>, QuadrantConfig> = {
  'high-fast': {
    id: 'high-fast',
    label: 'Alto valor · Saída rápida',
    shortLabel: 'Alto valor / Rápido',
  },
  'low-fast': {
    id: 'low-fast',
    label: 'Barato · Saída rápida',
    shortLabel: 'Barato / Rápido',
  },
  'high-slow': {
    id: 'high-slow',
    label: 'Alto valor · Saída lenta',
    shortLabel: 'Alto valor / Lento',
  },
  'low-slow': {
    id: 'low-slow',
    label: 'Barato · Saída lenta',
    shortLabel: 'Barato / Lento',
  },
};

export const REFERENCE_PRICES: Record<string, number> = {
  'FIAT STRADA': 92000,
  'CHEVROLET ONIX': 72500,
  'HYUNDAI HB20': 74000,
  'VOLKSWAGEN POLO': 86000,
  'FIAT MOBI': 56000,
  'RENAULT KWID': 52000,
  'VOLKSWAGEN GOL': 54000,
  'CHEVROLET TRACKER': 112000,
  'HYUNDAI CRETA': 118000,
  'VOLKSWAGEN T-CROSS': 124000,
  'JEEP COMPASS': 152000,
  'JEEP RENEGADE': 104000,
  'TOYOTA COROLLA CROSS': 168000,
  'HONDA HR-V': 142000,
  'NISSAN KICKS': 106000,
  'FIAT PULSE': 98000,
  'FIAT FASTBACK': 128000,
  'HONDA CIVIC': 120000,
  'TOYOTA COROLLA': 130000,
  'FIAT TORO': 138000,
  'TOYOTA HILUX': 245000,
  'CHEVROLET S10': 210000,
  'FORD RANGER': 235000,
  'VOLKSWAGEN NIVUS': 115000,
  'PEUGEOT 208': 79000,
  'CITROEN C3': 68000,
  'RENAULT DUSTER': 95000,
  'CHEVROLET SPIN': 88000,
  'TOYOTA YARIS': 89000,
  'HONDA CITY': 99000,
  'HYUNDAI TUCSON': 82000,
  'MITSUBISHI ECLIPSE CROSS': 148000,
  'CHEVROLET MONTANA': 110000,
  'VOLKSWAGEN SAVEIRO': 78000,
  'RENAULT OROCH': 94000,
  'BMW 320I': 285000,
  'AUDI A3': 220000,
  'MERCEDES-BENZ C180': 195000,
  'VOLVO XC60': 310000,
  'CAOA CHERY TIGGO 5X': 114000,
  'CAOA CHERY TIGGO 7': 139000,
  'CAOA CHERY TIGGO 8': 179000,
  'RAM RAMPAGE': 239000,
  'BYD SONG PLUS': 229000,
  'BYD DOLPHIN': 149000,
  'GWM HAVAL H6': 214000,
  'KIA SPORTAGE': 175000,
  'SUBARU FORESTER': 125000,
  'MITSUBISHI PAJERO': 260000,
  'SUZUKI JIMNY': 145000,
};

export function getPrice(item: RankingItem): number {
  if (item.avgPrice != null && item.avgPrice > 0) return item.avgPrice;
  const key = (item.brandModel || '').toUpperCase().trim();
  if (REFERENCE_PRICES[key]) return REFERENCE_PRICES[key];
  for (const [name, price] of Object.entries(REFERENCE_PRICES)) {
    if (key.includes(name) || name.includes(key)) return price;
  }
  return 85000;
}

export function getSampleSize(item: RankingItem): number {
  if (item.sampleSize != null && item.sampleSize > 0) return item.sampleSize;
  return Math.max(14, 70 - item.position * 2);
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
