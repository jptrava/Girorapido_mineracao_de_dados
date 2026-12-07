import axios from 'axios';
import type {
  LoginRequest,
  RegisterRequest,
  AuthResponse,
  RankingResponse,
  RankingDetail,
  RankingOverview,
  RankingRowKey,
  RankingLevel,
  PeriodType,
  RankingFilters,
  OpportunityFilters,
  OpportunityModel,
  OpportunityResponse,
  PlanId,
  MiningOptionsResponse,
  SimilarVehiclesRequest,
  SimilarVehiclesResponse,
  KMeansResponse,
  KnnEvaluationResponse,
  AprioriResponse,
  DecisionTreeResponse,
  TreePredictRequest,
  TreePredictResponse,
} from '../types';

/* ── Constants ────────────────────────────────────────────── */
const TOKEN_KEY = 'girorapido_token';

/* ── Axios Instance ───────────────────────────────────────── */
const api = axios.create({
  // Empty baseURL — requests go through Vite proxy (see vite.config.ts)
  baseURL: '',
  headers: {
    'Content-Type': 'application/json',
  },
});

/* ── Token Helpers ────────────────────────────────────────── */
export function isJwtExpired(token: string): boolean {
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64Url = parts[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    const payload = JSON.parse(jsonPayload);
    if (!payload.exp) return false;
    // Se o timestamp atual passou do exp (em segundos)
    return Date.now() >= payload.exp * 1000;
  } catch {
    return false;
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

export function isAuthenticated(): boolean {
  const token = getToken();
  if (!token) return false;
  if (isJwtExpired(token)) {
    removeToken();
    return false;
  }
  return true;
}

/* ── Auth Endpoints ───────────────────────────────────────── */
export async function login(credentials: LoginRequest): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>('/auth/login', credentials);
  setToken(data.token);
  return data;
}

/** Cria a sessão de pagamento do Stripe. A conta só passa a existir depois que o pagamento é confirmado. */
export async function createCheckout(request: RegisterRequest): Promise<string> {
  const { data } = await api.post<{ url: string }>('/billing/checkout', request);
  return data.url;
}

/** true quando o pagamento foi confirmado pelo webhook e a conta já existe. */
export async function getCheckoutReady(sessionId: string): Promise<boolean> {
  const { data } = await api.get<{ ready: boolean }>('/billing/checkout-status', {
    params: { session_id: sessionId },
  });
  return data.ready;
}

/** Situação da assinatura do usuário logado; `canResubscribe` = precisa de uma nova assinatura. */
export interface SubscriptionInfo {
  status: string | null;
  canResubscribe: boolean;
  /** Fim do período já pago (ISO); null se desconhecido. */
  currentPeriodEnd: string | null;
  /** Plano da assinatura; null = nunca assinou. */
  plan: PlanId | null;
  /** A conta pode usar a aba Oportunidades (Ultimate ativo ou admin). */
  opportunities: boolean;
}

export async function getSubscription(): Promise<SubscriptionInfo> {
  const { data } = await api.get<SubscriptionInfo>('/billing/subscription');
  return data;
}

/** Checkout para quem já tem conta e cuja assinatura acabou. Sem `plan`, repete o plano anterior. */
export async function createResubscribeCheckout(plan?: PlanId): Promise<string> {
  const { data } = await api.post<{ url: string }>('/billing/resubscribe', null, { params: { plan } });
  return data.url;
}

/** URL da página do Stripe que confirma o upgrade Padrão → Ultimate (mesma assinatura). */
export async function createUpgradeSession(): Promise<string> {
  const { data } = await api.post<{ url: string }>('/billing/upgrade');
  return data.url;
}

/** URL do portal do Stripe para gerenciar a assinatura. */
export async function createPortalSession(): Promise<string> {
  const { data } = await api.post<{ url: string }>('/billing/portal');
  return data.url;
}

export function logout(): void {
  removeToken();
  window.location.href = '/login';
}

/* ── Ranking Endpoints ────────────────────────────────────── */

const MIN_SALES: Record<RankingFilters['minSales'], number | undefined> = {
  all: undefined,
  min5: 5,
  min10: 10,
};

/** Converte os filtros da UI nos query params de GET /ranking, omitindo os vazios. */
export function toRankingParams(filters: RankingFilters): Record<string, string | number> {
  const params: Record<string, string | number | null | undefined> = {
    city: filters.city.trim(),
    brand: filters.brand,
    search: filters.search.trim(),
    minDays: filters.minDays,
    maxDays: filters.maxDays,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    minYear: filters.minYear,
    maxYear: filters.maxYear,
    minSales: MIN_SALES[filters.minSales],
    sortBy: filters.sortBy,
    sortDirection: filters.sortDirection,
  };
  return Object.fromEntries(
    Object.entries(params).filter(([, v]) => v != null && v !== '')
  ) as Record<string, string | number>;
}

export async function getRanking(
  region: string,
  period: PeriodType = 'LAST_30_DAYS',
  page: number = 0,
  size: number = 20,
  filters: RankingFilters,
  level: RankingLevel = 'year'
): Promise<RankingResponse> {
  const { data } = await api.get<RankingResponse>('/ranking', {
    params: { region, period, level, page, size, ...toRankingParams(filters) },
  });
  return data;
}

/* ── Oportunidades de particular ──────────────────────────── */

export async function getOpportunities(
  region: string,
  page: number,
  size: number,
  filters: OpportunityFilters,
  target?: RankingRowKey
): Promise<OpportunityResponse> {
  // Com modelo selecionado, marca e busca só afetam a coluna do top 30.
  const optional = target
    ? { city: filters.city, model: target.normalizedModel, year: target.vehicleYear }
    : { city: filters.city, brand: filters.brand, search: filters.search.trim() };
  const { data } = await api.get<OpportunityResponse>('/ranking/opportunities', {
    params: { region, page, size, ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== '')) },
  });
  return data;
}

/** Top 30 da semana na UF, com quantidade de ofertas e melhor margem de cada modelo. */
export async function getOpportunityModels(region: string, city: string = ''): Promise<OpportunityModel[]> {
  const { data } = await api.get<OpportunityModel[]>('/ranking/opportunities/models', {
    params: city ? { region, city } : { region },
  });
  return data;
}

export async function getOpportunityCities(region: string): Promise<string[]> {
  const { data } = await api.get<string[]>('/ranking/opportunities/cities', { params: { region } });
  return data;
}

export async function getOpportunityBrands(region: string): Promise<string[]> {
  const { data } = await api.get<string[]>('/ranking/opportunities/brands', { params: { region } });
  return data;
}

/** KPIs e pontos da matriz para os mesmos filtros da tabela (sem paginação). */
export async function getRankingOverview(
  region: string,
  period: PeriodType,
  filters: RankingFilters,
  level: RankingLevel = 'year'
): Promise<RankingOverview> {
  const { data } = await api.get<RankingOverview>('/ranking/overview', {
    params: { region, period, level, ...toRankingParams({ ...filters, sortBy: null, sortDirection: null }) },
  });
  return data;
}

/** Marcas com dados na UF. Sem fallback: erro na API = lista vazia no filtro (nada inventado). */
export async function getBrands(region: string): Promise<string[]> {
  const { data } = await api.get<string[]>('/ranking/brands', { params: { region } });
  return data;
}

/** Detalhe da linha (modelo + ano, ou ano 0 = todos os anos) na UF/cidade/período. */
export async function getRankingDetail(
  region: string,
  row: RankingRowKey,
  city: string,
  period: PeriodType
): Promise<RankingDetail> {
  const { data } = await api.get<RankingDetail>('/ranking/details', {
    params: { region, model: row.normalizedModel, year: row.vehicleYear, period, ...(city && { city }) },
  });
  return data;
}

export async function getCities(region: string): Promise<string[]> {
  const { data } = await api.get<string[]>('/ranking/cities', {
    params: { region },
  });
  return data;
}

/* ── Mineração de Dados (KDD / KNN / K-Means) ─────────────── */

export async function getMiningOptions(): Promise<MiningOptionsResponse> {
  const { data } = await api.get<MiningOptionsResponse>('/mining/options');
  return data;
}

export async function getSimilarVehicles(payload: SimilarVehiclesRequest): Promise<SimilarVehiclesResponse> {
  const { data } = await api.post<SimilarVehiclesResponse>('/mining/similar', payload);
  return data;
}

export async function getKMeansClusters(
  k: number = 4,
  state: string = 'ALL',
  status: string = 'ALL'
): Promise<KMeansResponse> {
  const { data } = await api.get<KMeansResponse>('/mining/clusters', {
    params: { k, state, status },
  });
  return data;
}

export async function getKnnEvaluation(): Promise<KnnEvaluationResponse> {
  const { data } = await api.get<KnnEvaluationResponse>('/mining/evaluation');
  return data;
}

export async function getAprioriRules(
  minSupport: number = 0.05,
  minConfidence: number = 0.45,
  target: string = 'GIRO',
  state: string = 'ALL'
): Promise<AprioriResponse> {
  const { data } = await api.get<AprioriResponse>('/mining/apriori', {
    params: { minSupport, minConfidence, target, state },
  });
  return data;
}

export async function getDecisionTree(maxDepth: number = 3): Promise<DecisionTreeResponse> {
  const { data } = await api.get<DecisionTreeResponse>('/mining/tree', {
    params: { maxDepth },
  });
  return data;
}

export async function predictDecisionTree(payload: TreePredictRequest): Promise<TreePredictResponse> {
  const { data } = await api.post<TreePredictResponse>('/mining/tree-predict', payload);
  return data;
}

export default api;

