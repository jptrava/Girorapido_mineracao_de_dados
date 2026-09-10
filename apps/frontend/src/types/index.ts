/* ── Auth Types ────────────────────────────────────────────── */

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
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
