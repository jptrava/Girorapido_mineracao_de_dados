import axios from 'axios';
import type {
  LoginRequest,
  AuthResponse,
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
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/* ── Response Interceptor — Handle 401 / 403 ──────────────── */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      axios.isAxiosError(error) &&
      (error.response?.status === 401 || error.response?.status === 403)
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

  const { data } = await api.get<RankingResponse>('/ranking', {
    params: {
      region,
      period,
      page,
      size,
      ...(city               && { city }),
      ...(filters?.search    && { search: filters.search }),
      ...(giroParams.minDays !== undefined && { minDays: giroParams.minDays }),
      ...(giroParams.maxDays !== undefined && { maxDays: giroParams.maxDays }),
      ...(priceParams.minPrice !== undefined && { minPrice: priceParams.minPrice }),
      ...(priceParams.maxPrice !== undefined && { maxPrice: priceParams.maxPrice }),
      ...(minOffers !== undefined && { minOffers }),
      ...(filters?.sortBy    && { sortBy: filters.sortBy }),
      ...(filters?.sortDirection && { sortDirection: filters.sortDirection }),
    },
  });
  return data;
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
