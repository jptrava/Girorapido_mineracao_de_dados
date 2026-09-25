import type { PeriodType, RankingItem, RankingFilters } from '../types';

export const DEMO_RANKING_ITEMS: RankingItem[] = [
  { position: 1, brandModel: 'FIAT STRADA', avgDaysOnMarket: 8, sampleSize: 42, avgPrice: 92000 },
  { position: 2, brandModel: 'CHEVROLET ONIX', avgDaysOnMarket: 11, sampleSize: 38, avgPrice: 72500 },
  { position: 3, brandModel: 'HYUNDAI HB20', avgDaysOnMarket: 13, sampleSize: 35, avgPrice: 74000 },
  { position: 4, brandModel: 'VOLKSWAGEN POLO', avgDaysOnMarket: 14, sampleSize: 31, avgPrice: 86000 },
  { position: 5, brandModel: 'FIAT MOBI', avgDaysOnMarket: 15, sampleSize: 28, avgPrice: 56000 },
  { position: 6, brandModel: 'VOLKSWAGEN T-CROSS', avgDaysOnMarket: 17, sampleSize: 25, avgPrice: 124000 },
  { position: 7, brandModel: 'CHEVROLET TRACKER', avgDaysOnMarket: 19, sampleSize: 22, avgPrice: 112000 },
  { position: 8, brandModel: 'HYUNDAI CRETA', avgDaysOnMarket: 21, sampleSize: 20, avgPrice: 118000 },
  { position: 9, brandModel: 'JEEP COMPASS', avgDaysOnMarket: 22, sampleSize: 19, avgPrice: 152000 },
  { position: 10, brandModel: 'TOYOTA COROLLA CROSS', avgDaysOnMarket: 23, sampleSize: 18, avgPrice: 168000 },
  { position: 11, brandModel: 'FIAT PULSE', avgDaysOnMarket: 24, sampleSize: 17, avgPrice: 98000 },
  { position: 12, brandModel: 'HONDA HR-V', avgDaysOnMarket: 26, sampleSize: 16, avgPrice: 142000 },
  { position: 13, brandModel: 'NISSAN KICKS', avgDaysOnMarket: 27, sampleSize: 15, avgPrice: 106000 },
  { position: 14, brandModel: 'FIAT FASTBACK', avgDaysOnMarket: 29, sampleSize: 14, avgPrice: 128000 },
  { position: 15, brandModel: 'TOYOTA COROLLA', avgDaysOnMarket: 30, sampleSize: 14, avgPrice: 130000 },
  { position: 16, brandModel: 'FIAT TORO', avgDaysOnMarket: 32, sampleSize: 13, avgPrice: 138000 },
  { position: 17, brandModel: 'RENAULT DUSTER', avgDaysOnMarket: 34, sampleSize: 12, avgPrice: 95000 },
  { position: 18, brandModel: 'TOYOTA HILUX', avgDaysOnMarket: 36, sampleSize: 11, avgPrice: 245000 },
  { position: 19, brandModel: 'JEEP RENEGADE', avgDaysOnMarket: 39, sampleSize: 10, avgPrice: 104000 },
  { position: 20, brandModel: 'CHEVROLET S10', avgDaysOnMarket: 42, sampleSize: 9, avgPrice: 210000 },
];

export function getDemoRanking(period: PeriodType, _region: string): RankingItem[] {
  if (period === 'THIS_WEEK') {
    return [
      { position: 1, brandModel: 'FIAT STRADA', avgDaysOnMarket: 5, sampleSize: 18, avgPrice: 91500 },
      { position: 2, brandModel: 'VOLKSWAGEN POLO', avgDaysOnMarket: 7, sampleSize: 16, avgPrice: 85000 },
      { position: 3, brandModel: 'HYUNDAI HB20', avgDaysOnMarket: 9, sampleSize: 14, avgPrice: 73500 },
      { position: 4, brandModel: 'CHEVROLET ONIX', avgDaysOnMarket: 10, sampleSize: 15, avgPrice: 72000 },
      { position: 5, brandModel: 'VOLKSWAGEN T-CROSS', avgDaysOnMarket: 12, sampleSize: 12, avgPrice: 122000 },
      { position: 6, brandModel: 'FIAT MOBI', avgDaysOnMarket: 13, sampleSize: 11, avgPrice: 55500 },
      { position: 7, brandModel: 'CHEVROLET TRACKER', avgDaysOnMarket: 14, sampleSize: 10, avgPrice: 111000 },
      { position: 8, brandModel: 'FIAT PULSE', avgDaysOnMarket: 15, sampleSize: 9, avgPrice: 97000 },
      { position: 9, brandModel: 'HYUNDAI CRETA', avgDaysOnMarket: 16, sampleSize: 9, avgPrice: 117500 },
      { position: 10, brandModel: 'JEEP COMPASS', avgDaysOnMarket: 18, sampleSize: 8, avgPrice: 151000 },
      { position: 11, brandModel: 'TOYOTA COROLLA CROSS', avgDaysOnMarket: 19, sampleSize: 8, avgPrice: 167000 },
      { position: 12, brandModel: 'HONDA HR-V', avgDaysOnMarket: 21, sampleSize: 7, avgPrice: 141000 },
      { position: 13, brandModel: 'FIAT FASTBACK', avgDaysOnMarket: 22, sampleSize: 7, avgPrice: 127000 },
      { position: 14, brandModel: 'NISSAN KICKS', avgDaysOnMarket: 23, sampleSize: 6, avgPrice: 105000 },
      { position: 15, brandModel: 'TOYOTA COROLLA', avgDaysOnMarket: 24, sampleSize: 6, avgPrice: 129000 },
      { position: 16, brandModel: 'FIAT TORO', avgDaysOnMarket: 26, sampleSize: 5, avgPrice: 137000 },
      { position: 17, brandModel: 'RENAULT DUSTER', avgDaysOnMarket: 27, sampleSize: 5, avgPrice: 94000 },
      { position: 18, brandModel: 'TOYOTA HILUX', avgDaysOnMarket: 29, sampleSize: 4, avgPrice: 243000 },
      { position: 19, brandModel: 'JEEP RENEGADE', avgDaysOnMarket: 31, sampleSize: 4, avgPrice: 103000 },
      { position: 20, brandModel: 'CHEVROLET S10', avgDaysOnMarket: 34, sampleSize: 4, avgPrice: 208000 },
    ];
  }

  if (period === 'THIS_MONTH') {
    return [
      { position: 1, brandModel: 'FIAT STRADA', avgDaysOnMarket: 10, sampleSize: 88, avgPrice: 92800 },
      { position: 2, brandModel: 'CHEVROLET ONIX', avgDaysOnMarket: 13, sampleSize: 82, avgPrice: 73000 },
      { position: 3, brandModel: 'HYUNDAI HB20', avgDaysOnMarket: 15, sampleSize: 76, avgPrice: 74500 },
      { position: 4, brandModel: 'VOLKSWAGEN POLO', avgDaysOnMarket: 16, sampleSize: 70, avgPrice: 86500 },
      { position: 5, brandModel: 'FIAT MOBI', avgDaysOnMarket: 18, sampleSize: 64, avgPrice: 56500 },
      { position: 6, brandModel: 'VOLKSWAGEN T-CROSS', avgDaysOnMarket: 20, sampleSize: 58, avgPrice: 125000 },
      { position: 7, brandModel: 'CHEVROLET TRACKER', avgDaysOnMarket: 22, sampleSize: 52, avgPrice: 113000 },
      { position: 8, brandModel: 'HYUNDAI CRETA', avgDaysOnMarket: 24, sampleSize: 48, avgPrice: 119000 },
      { position: 9, brandModel: 'JEEP COMPASS', avgDaysOnMarket: 25, sampleSize: 44, avgPrice: 153000 },
      { position: 10, brandModel: 'TOYOTA COROLLA CROSS', avgDaysOnMarket: 27, sampleSize: 40, avgPrice: 169000 },
      { position: 11, brandModel: 'FIAT PULSE', avgDaysOnMarket: 28, sampleSize: 38, avgPrice: 99000 },
      { position: 12, brandModel: 'HONDA HR-V', avgDaysOnMarket: 30, sampleSize: 36, avgPrice: 143000 },
      { position: 13, brandModel: 'NISSAN KICKS', avgDaysOnMarket: 32, sampleSize: 34, avgPrice: 107000 },
      { position: 14, brandModel: 'FIAT FASTBACK', avgDaysOnMarket: 33, sampleSize: 32, avgPrice: 129000 },
      { position: 15, brandModel: 'TOYOTA COROLLA', avgDaysOnMarket: 35, sampleSize: 30, avgPrice: 131000 },
      { position: 16, brandModel: 'FIAT TORO', avgDaysOnMarket: 37, sampleSize: 28, avgPrice: 139000 },
      { position: 17, brandModel: 'RENAULT DUSTER', avgDaysOnMarket: 39, sampleSize: 26, avgPrice: 96000 },
      { position: 18, brandModel: 'TOYOTA HILUX', avgDaysOnMarket: 42, sampleSize: 24, avgPrice: 247000 },
      { position: 19, brandModel: 'JEEP RENEGADE', avgDaysOnMarket: 44, sampleSize: 22, avgPrice: 105000 },
      { position: 20, brandModel: 'CHEVROLET S10', avgDaysOnMarket: 48, sampleSize: 20, avgPrice: 212000 },
    ];
  }

  // CURRENT (Padrão 30 dias)
  return DEMO_RANKING_ITEMS;
}

export function filterDemoRanking(
  items: RankingItem[],
  filters: Partial<RankingFilters>
): RankingItem[] {
  let res = [...items];

  if (filters.search) {
    const q = filters.search.toLowerCase().trim();
    res = res.filter((i) => i.brandModel.toLowerCase().includes(q));
  }

  if (filters.giro === 'fast') {
    res = res.filter((i) => i.avgDaysOnMarket <= 15);
  } else if (filters.giro === 'normal') {
    res = res.filter((i) => i.avgDaysOnMarket >= 16 && i.avgDaysOnMarket <= 30);
  } else if (filters.giro === 'slow') {
    res = res.filter((i) => i.avgDaysOnMarket > 30);
  }

  if (filters.price === 'economy') {
    res = res.filter((i) => (i.avgPrice ?? 0) <= 80000);
  } else if (filters.price === 'mid') {
    res = res.filter((i) => (i.avgPrice ?? 0) >= 80000 && (i.avgPrice ?? 0) <= 140000);
  } else if (filters.price === 'premium') {
    res = res.filter((i) => (i.avgPrice ?? 0) > 140000);
  }

  if (filters.minOffers === 'min5') {
    res = res.filter((i) => (i.sampleSize ?? 0) >= 5);
  } else if (filters.minOffers === 'min10') {
    res = res.filter((i) => (i.sampleSize ?? 0) >= 10);
  }

  if (filters.sortBy) {
    const dir = filters.sortDirection === 'DESC' ? -1 : 1;
    res.sort((a, b) => {
      if (filters.sortBy === 'days') return (a.avgDaysOnMarket - b.avgDaysOnMarket) * dir;
      if (filters.sortBy === 'price') return ((a.avgPrice ?? 0) - (b.avgPrice ?? 0)) * dir;
      if (filters.sortBy === 'offers') return ((a.sampleSize ?? 0) - (b.sampleSize ?? 0)) * dir;
      if (filters.sortBy === 'model') return a.brandModel.localeCompare(b.brandModel) * dir;
      return 0;
    });
  }

  return res.map((item, idx) => ({ ...item, position: idx + 1 }));
}
