export interface VehicleModel {
  id: string;
  brand: string;
  model: string;
  version: string;
  modelYear: number;
  fipeCode?: string;
  category: string;
}

export interface DealerListing {
  id: string;
  sourcePortal: string;
  externalId: string;
  dealerName: string;
  price: number;
  mileage: number;
  regionDDD: string;
  status: 'Active' | 'Removed' | 'Ghost';
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface GiroMetric {
  id: string;
  regionDDD: string;
  vehicleModelId: string;
  timeToSellDays: number;
  activeSupplyCount: number;
  salesVolume30d: number;
  giroScore: number;
  vehicleModel?: VehicleModel;
}

export interface BuyListRecommendation {
  vehicleModelId: string;
  rank: number;
  brand: string;
  model: string;
  version: string;
  modelYear: number;
  category: string;
  regionDDD: string;
  giroScore: number;
  timeToSellDays: number;
  activeSupplyCount: number;
  salesVolume30d: number;
  suggestedBuyPriceMin: number;
  suggestedBuyPriceMax: number;
  avgMarketPrice: number;
  statusLabel: 'Alta Liquidez' | 'Médio Giro' | 'Saturado';
  statusCode: 'hot' | 'medium' | 'cold';
  fipeText: string;
  verdict: string;
  trendChartData: number[];
}
