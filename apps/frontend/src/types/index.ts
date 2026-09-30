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
  /** Média de dias de pátio das vendas na janela; null quando não houve venda. */
  avgDaysOnMarket: number | null;
  /** Unidades vendidas na janela selecionada. */
  salesVolume: number;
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
  /** Média de dias de pátio na janela pedida; null sem vendas na janela. */
  avgDaysOnMarket: number | null;
  avgPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  activeListingsCount: number;
  listings: ListingSummary[];
}

/* ── Filter Types ─────────────────────────────────────────── */

/** Janela móvel das métricas de giro (calculadas pelo Worker a partir das vendas). */
export type PeriodType = 'LAST_30_DAYS' | 'LAST_7_DAYS';

/* ── Ranking Filter Types ─────────────────────────────────── */

/** Filtro de mínimo de vendas na janela. */
export type MinSalesFilter = 'all' | 'min5' | 'min10';

/** Colunas ordenáveis da tabela. */
export type SortColumn = 'days' | 'price' | 'sales' | 'model';

/** Direção de ordenação. */
export type SortDirection = 'ASC' | 'DESC' | null;

/** Objeto consolidado de todos os filtros de ranking. Faixas usam null para "sem limite". */
export interface RankingFilters {
  search: string;
  brand: string;
  city: string;
  minPrice: number | null;
  maxPrice: number | null;
  minDays: number | null;
  maxDays: number | null;
  minYear: number | null;
  maxYear: number | null;
  minSales: MinSalesFilter;
  sortBy: SortColumn | null;
  sortDirection: SortDirection;
}

/** Valor padrão dos filtros. */
export const DEFAULT_RANKING_FILTERS: RankingFilters = {
  search: '',
  brand: '',
  city: '',
  minPrice: null,
  maxPrice: null,
  minDays: null,
  maxDays: null,
  minYear: null,
  maxYear: null,
  minSales: 'all',
  sortBy: null,
  sortDirection: null,
};

/** Atalho de 1 clique que preenche os dois lados de uma faixa. */
export interface RangePreset {
  label: string;
  min: number | null;
  max: number | null;
}

export const PRICE_PRESETS: RangePreset[] = [
  { label: 'Até R$ 50 mil', min: null, max: 50000 },
  { label: 'R$ 50k – 80k', min: 50000, max: 80000 },
  { label: 'R$ 80k – 120k', min: 80000, max: 120000 },
  { label: 'Acima de R$ 120k', min: 120000, max: null },
];

/**
 * Mesmas faixas das badges da tabela (≤ 15, > 15 e ≤ 30, > 30). A média de dias tem 2 casas
 * decimais, então os limites inferiores são 15.01/30.01 — com 16/31, 15.5 não caberia em nenhuma.
 */
export const GIRO_PRESETS: RangePreset[] = [
  { label: 'Alta Saída (até 15d)', min: null, max: 15 },
  { label: 'Giro Regular (15–30d)', min: 15.01, max: 30 },
  { label: 'Giro Lento (> 30d)', min: 30.01, max: null },
];

export const YEAR_PRESETS: RangePreset[] = [
  { label: '2022 ou mais novo', min: 2022, max: null },
  { label: '2019 – 2021', min: 2019, max: 2021 },
  { label: 'Até 2018', min: null, max: 2018 },
];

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

/** Faixas de giro (usado nos rótulos de status da landing page). */
export type GiroFilter = 'all' | 'fast' | 'normal' | 'slow';

export const GIRO_FILTER_LABELS: Record<GiroFilter, string> = {
  all: 'Todos',
  fast: 'Alta Saída',
  normal: 'Giro Regular',
  slow: 'Giro Lento',
};

/** Rótulos das opções de mínimo de vendas. */
export const MIN_SALES_LABELS: Record<MinSalesFilter, string> = {
  all: 'Qualquer qtd.',
  min5: '≥ 5 vendas',
  min10: '≥ 10 vendas',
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
  LAST_30_DAYS: 'Últimos 30 Dias',
  LAST_7_DAYS: 'Últimos 7 Dias',
};

