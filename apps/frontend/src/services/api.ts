import axios from 'axios';
import type {
  LoginRequest,
  AuthResponse,
  RegisterRequest,
  RegisterResponse,
  RankingResponse,
  RankingDetail,
  PeriodType,
  RankingFilters,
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

/* ── Request Interceptor — Inject JWT ─────────────────────── */
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token && token !== 'dev-demo-token') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/* ── Response Interceptor — Handle 401 ────────────────────── */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 401 indica token inválido ou expirado em rotas autenticadas
    if (
      axios.isAxiosError(error) &&
      error.response?.status === 401 &&
      getToken() &&
      getToken() !== 'dev-demo-token'
    ) {
      removeToken();
      // Only redirect if not already on login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login?expired=true';
      }
    }
    return Promise.reject(error);
  }
);

/* ── Token Helpers ────────────────────────────────────────── */
export function isJwtExpired(token: string): boolean {
  if (!token || token === 'dev-demo-token') return false;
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

/** Cria a conta (201). O backend não devolve token; é preciso chamar `login` em seguida. */
export async function register(request: RegisterRequest): Promise<RegisterResponse> {
  const { data } = await api.post<RegisterResponse>('/auth/register', request);
  return data;
}

export function logout(): void {
  removeToken();
  window.location.href = '/login';
}

/* ── Ranking Endpoints ────────────────────────────────────── */

/**
 * Traduz o filtro de giro (pills) para os parâmetros minDays/maxDays da API.
 */
function resolveGiroParams(giro: RankingFilters['giro']): {
  minDays?: number;
  maxDays?: number;
} {
  switch (giro) {
    case 'fast':   return { minDays: 0, maxDays: 15 };
    case 'normal': return { minDays: 16, maxDays: 30 };
    case 'slow':   return { minDays: 31 };
    default:       return {};
  }
}

/**
 * Traduz o filtro de preço (pills) para os parâmetros minPrice/maxPrice da API.
 */
function resolvePriceParams(price: RankingFilters['price']): {
  minPrice?: number;
  maxPrice?: number;
} {
  switch (price) {
    case 'economy': return { maxPrice: 80000 };
    case 'mid':     return { minPrice: 80000, maxPrice: 140000 };
    case 'premium': return { minPrice: 140000 };
    default:        return {};
  }
}

/**
 * Traduz o filtro de amostra mínima para o parâmetro minOffers da API.
 */
function resolveMinOffers(minOffers: RankingFilters['minOffers']): number | undefined {
  switch (minOffers) {
    case 'min5':  return 5;
    case 'min10': return 10;
    default:      return undefined;
  }
}

export async function getRanking(
  region: string,
  period: PeriodType = 'CURRENT',
  page: number = 0,
  size: number = 20,
  filters?: Partial<RankingFilters>,
  city?: string
): Promise<RankingResponse> {
  const giroParams  = resolveGiroParams(filters?.giro ?? 'all');
  const priceParams = resolvePriceParams(filters?.price ?? 'all');
  const minOffers   = resolveMinOffers(filters?.minOffers ?? 'all');

  // Custom numeric ranges take precedence over preset pills
  const finalMinDays = filters?.minDaysCustom != null ? filters.minDaysCustom : giroParams.minDays;
  const finalMaxDays = filters?.maxDaysCustom != null ? filters.maxDaysCustom : giroParams.maxDays;
  const finalMinPrice = filters?.minPriceCustom != null ? filters.minPriceCustom : priceParams.minPrice;
  const finalMaxPrice = filters?.maxPriceCustom != null ? filters.maxPriceCustom : priceParams.maxPrice;

  const { data } = await api.get<RankingResponse>('/ranking', {
    params: {
      region,
      period,
      page,
      size,
      ...(city               && { city }),
      ...(filters?.brand     && { brand: filters.brand }),
      ...(filters?.search    && { search: filters.search }),
      ...(finalMinDays !== undefined && { minDays: finalMinDays }),
      ...(finalMaxDays !== undefined && { maxDays: finalMaxDays }),
      ...(finalMinPrice !== undefined && { minPrice: finalMinPrice }),
      ...(finalMaxPrice !== undefined && { maxPrice: finalMaxPrice }),
      ...(minOffers !== undefined && { minOffers }),
      ...(filters?.sortBy    && { sortBy: filters.sortBy }),
      ...(filters?.sortDirection && { sortDirection: filters.sortDirection }),
    },
  });
  return data;
}

export async function getRankingOverview(
  region: string,
  period: PeriodType = 'CURRENT',
  filters?: Partial<RankingFilters>,
  city?: string
): Promise<import('../types').RankingOverviewResponse | null> {
  const giroParams  = resolveGiroParams(filters?.giro ?? 'all');
  const priceParams = resolvePriceParams(filters?.price ?? 'all');
  const minOffers   = resolveMinOffers(filters?.minOffers ?? 'all');

  const finalMinDays = filters?.minDaysCustom != null ? filters.minDaysCustom : giroParams.minDays;
  const finalMaxDays = filters?.maxDaysCustom != null ? filters.maxDaysCustom : giroParams.maxDays;
  const finalMinPrice = filters?.minPriceCustom != null ? filters.minPriceCustom : priceParams.minPrice;
  const finalMaxPrice = filters?.maxPriceCustom != null ? filters.maxPriceCustom : priceParams.maxPrice;

  try {
    const { data } = await api.get<import('../types').RankingOverviewResponse>('/ranking/overview', {
      params: {
        region,
        period,
        ...(city               && { city }),
        ...(filters?.brand     && { brand: filters.brand }),
        ...(filters?.search    && { search: filters.search }),
        ...(finalMinDays !== undefined && { minDays: finalMinDays }),
        ...(finalMaxDays !== undefined && { maxDays: finalMaxDays }),
        ...(finalMinPrice !== undefined && { minPrice: finalMinPrice }),
        ...(finalMaxPrice !== undefined && { maxPrice: finalMaxPrice }),
        ...(minOffers !== undefined && { minOffers }),
      },
    });
    return data;
  } catch {
    // Graceful fallback se o backend ainda estiver implementando o endpoint
    return null;
  }
}

export async function getBrands(region?: string): Promise<string[]> {
  try {
    const { data } = await api.get<string[]>('/ranking/brands', {
      params: { ...(region && { region }) },
    });
    if (Array.isArray(data) && data.length > 0) {
      return data;
    }
  } catch {
    // Silently fallback to catalog
  }
  return import('../types').then((m) => m.COMMON_BRANDS);
}

export async function getRankingDetail(
  region: string,
  model: string
): Promise<RankingDetail> {
  const { data } = await api.get<RankingDetail>('/ranking/details', {
    params: { region, model },
  });
  return data;
}

export async function getCities(region: string): Promise<string[]> {
  const { data } = await api.get<string[]>('/ranking/cities', {
    params: { region },
  });
  return data;
}

export default api;

