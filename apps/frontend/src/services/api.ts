import axios from 'axios';
import type {
  LoginRequest,
  AuthResponse,
  RegisterRequest,
  RegisterResponse,
  RankingResponse,
  RankingDetail,
  RankingItem,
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
  filters: RankingFilters
): Promise<RankingResponse> {
  const { data } = await api.get<RankingResponse>('/ranking', {
    params: { region, period, page, size, ...toRankingParams(filters) },
  });
  return data;
}

// ponytail: limitado pelo catálogo vehicle_models (86 modelos); paginar se o catálogo passar disso.
const OVERVIEW_SIZE = 200;

/** Todos os modelos da região com os filtros atuais (sem paginação), para matriz e KPIs. */
export async function getRankingOverview(
  region: string,
  period: PeriodType,
  filters: RankingFilters
): Promise<RankingItem[]> {
  const { data } = await api.get<RankingResponse>('/ranking', {
    params: {
      region,
      period,
      page: 0,
      size: OVERVIEW_SIZE,
      ...toRankingParams({ ...filters, sortBy: null, sortDirection: null }),
    },
  });
  return data.content;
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
  model: string,
  period: PeriodType
): Promise<RankingDetail> {
  const { data } = await api.get<RankingDetail>('/ranking/details', {
    params: { region, model, period },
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

