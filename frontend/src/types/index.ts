// Raw DTOs returned by .NET API endpoints
export interface ApiBuyListRecommendationDto {
  vehicleModelId: string;
  brand: string;
  model: string;
  version: string;
  modelYear: number;
  fipeCode?: string;
  giroScore: number;
  timeToSellDays: number;
  activeSupplyCount: number;
  salesVolume30d: number;
  recommendationTag: string; // "HOT_BUY" | "GOOD_GIRO" | "SLOW_GIRO"
}

export interface ApiVehicleModelDto {
  id: string;
  brand: string;
  model: string;
  version: string;
  modelYear: number;
  fipeCode?: string;
  category: string;
}

// Domain Models used in React Components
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

// Mapper Utilities
export function mapApiRecommendationToDomain(
  dto: ApiBuyListRecommendationDto,
  index: number,
  regionDDD: string
): BuyListRecommendation {
  let statusCode: 'hot' | 'medium' | 'cold' = 'hot';
  let statusLabel: 'Alta Liquidez' | 'Médio Giro' | 'Saturado' = 'Alta Liquidez';

  if (dto.giroScore >= 75) {
    statusCode = 'hot';
    statusLabel = 'Alta Liquidez';
  } else if (dto.giroScore >= 50) {
    statusCode = 'medium';
    statusLabel = 'Médio Giro';
  } else {
    statusCode = 'cold';
    statusLabel = 'Saturado';
  }

  const fipeText = dto.fipeCode ? `FIPE: ${dto.fipeCode}` : 'Tabela FIPE indisponível';
  const verdict =
    statusCode === 'hot'
      ? `O ${dto.brand} ${dto.model} é um dos modelos com maior velocidade de giro na região. Excelente liquidez com tempo de pátio estimado em ${dto.timeToSellDays} dias.`
      : statusCode === 'medium'
      ? `O ${dto.brand} ${dto.model} apresenta giro moderado na região. Estoque ativo de ${dto.activeSupplyCount} unidades exige atenção na precificação de compra.`
      : `O ${dto.brand} ${dto.model} apresenta desaceleração na região. Estoque ativo concorrente elevado em relação ao volume de saídas nos últimos 30 dias.`;

  // Estimate mock trend chart for display
  const baseSales = dto.salesVolume30d;
  const trendChartData = [
    Math.round(baseSales * 0.8),
    Math.round(baseSales * 0.85),
    Math.round(baseSales * 0.9),
    Math.round(baseSales * 0.95),
    baseSales,
  ];

  return {
    vehicleModelId: dto.vehicleModelId,
    rank: index + 1,
    brand: dto.brand,
    model: dto.model,
    version: dto.version,
    modelYear: dto.modelYear,
    category: 'Veículo Passeio',
    regionDDD,
    giroScore: dto.giroScore,
    timeToSellDays: dto.timeToSellDays,
    activeSupplyCount: dto.activeSupplyCount,
    salesVolume30d: dto.salesVolume30d,
    suggestedBuyPriceMin: 45000,
    suggestedBuyPriceMax: 48500,
    avgMarketPrice: 52000,
    statusLabel,
    statusCode,
    fipeText,
    verdict,
    trendChartData,
  };
}

export function mapApiVehicleToDomain(dto: ApiVehicleModelDto): VehicleModel {
  return {
    id: dto.id,
    brand: dto.brand,
    model: dto.model,
    version: dto.version,
    modelYear: dto.modelYear,
    fipeCode: dto.fipeCode,
    category: dto.category,
  };
}
