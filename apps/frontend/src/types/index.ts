/* ── Auth Types ────────────────────────────────────────────── */

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
}

/** Payload de POST /auth/register: e-mail válido e senha de 8 a 100 caracteres. */
export interface RegisterRequest {
  email: string;
  password: string;
}

export interface RegisterResponse {
  id: string;
  email: string;
  role: string;
}

/* ── Ranking Types ────────────────────────────────────────── */

export interface RankingItem {
  position: number;
  brandModel: string;
  avgDaysOnMarket: number;
  sampleSize: number | null;
  avgPrice: number | null;
}

export interface RankingResponse {
  content: RankingItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/* ── Detail Types ─────────────────────────────────────────── */

export interface ListingSummary {
  store: string;
  price: number;
  mileage: number;
  vehicleYear: number;
  originalUrl: string;
}

export interface RankingDetail {
  brandModel: string;
  avgDaysOnMarket: number;
  avgPrice: number;
  minPrice: number;
  maxPrice: number;
  activeListingsCount: number;
  listings: ListingSummary[];
}

/* ── Filter Types ─────────────────────────────────────────── */

export type PeriodType = 'CURRENT' | 'THIS_WEEK' | 'THIS_MONTH';

/* ── Ranking Filter Types ─────────────────────────────────── */

/** Filtro de giro/tempo de pátio (pills). */
export type GiroFilter = 'all' | 'fast' | 'normal' | 'slow';

/** Filtro de faixa de preço (tíquete médio). */
export type PriceFilter = 'all' | 'economy' | 'mid' | 'premium';

/** Filtro de amostra mínima. */
export type MinOffersFilter = 'all' | 'min5' | 'min10';

/** Colunas ordenáveis da tabela. */
export type SortColumn = 'days' | 'price' | 'offers' | 'model';

/** Direção de ordenação. */
export type SortDirection = 'ASC' | 'DESC' | null;

/** Objeto consolidado de todos os filtros de ranking. */
export interface RankingFilters {
  giro: GiroFilter;
  price: PriceFilter;
  minOffers: MinOffersFilter;
  search: string;
  brand: string;
  minDaysCustom?: number | null;
  maxDaysCustom?: number | null;
  minPriceCustom?: number | null;
  maxPriceCustom?: number | null;
  sortBy: SortColumn | null;
  sortDirection: SortDirection;
}

/** Valor padrão dos filtros. */
export const DEFAULT_RANKING_FILTERS: RankingFilters = {
  giro: 'all',
  price: 'all',
  minOffers: 'all',
  search: '',
  brand: '',
  minDaysCustom: null,
  maxDaysCustom: null,
  minPriceCustom: null,
  maxPriceCustom: null,
  sortBy: null,
  sortDirection: null,
};

/* ── Overview & Analytics Types ───────────────────────────── */

export interface MatrixPoint {
  brandModel: string;
  avgDaysOnMarket: number;
  avgPrice: number;
  sampleSize: number;
}

export interface RankingOverviewKpis {
  totalModels: number;
  totalActiveOffers: number;
  avgDaysOnLot: number;
  avgTicketPrice: number;
  topTurnoverModel?: {
    brandModel: string;
    avgDaysOnMarket: number;
  };
}

export interface RankingOverviewResponse {
  region: string;
  kpis: RankingOverviewKpis;
  matrixPoints: MatrixPoint[];
}

export const COMMON_BRANDS: string[] = [
  'CHEVROLET',
  'CITROEN',
  'FIAT',
  'FORD',
  'HONDA',
  'HYUNDAI',
  'JEEP',
  'NISSAN',
  'PEUGEOT',
  'RENAULT',
  'TOYOTA',
  'VOLKSWAGEN',
  'BMW',
  'BYD',
  'GWM',
  'MERCEDES-BENZ',
];

/** Rótulos das pills de giro. */
export const GIRO_FILTER_LABELS: Record<GiroFilter, string> = {
  all: 'Todos',
  fast: 'Alta Saída',
  normal: 'Giro Regular',
  slow: 'Giro Lento',
};

/** Rótulos das pills de preço. */
export const PRICE_FILTER_LABELS: Record<PriceFilter, string> = {
  all: 'Todos',
  economy: 'Econômicos',
  mid: 'Intermediários',
  premium: 'Premium / SUVs',
};

/** Rótulos das pills de ofertas mínimas. */
export const MIN_OFFERS_LABELS: Record<MinOffersFilter, string> = {
  all: 'Qualquer qtd.',
  min5: '≥ 5 ofertas',
  min10: '≥ 10 ofertas',
};

export interface BrazilianState {
  uf: string;
  name: string;
}

export const BRAZILIAN_STATES: BrazilianState[] = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'TO', name: 'Tocantins' },
];

export const PERIOD_LABELS: Record<PeriodType, string> = {
  CURRENT: 'Atual (30 dias)',
  THIS_WEEK: 'Esta Semana',
  THIS_MONTH: 'Este Mês',
};

