import axios from 'axios';
import type {
  LoginRequest,
  AuthResponse,
  RankingResponse,
  RankingDetail,
  PeriodType,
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

/* ── Response Interceptor — Handle 401 ────────────────────── */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
      removeToken();
      // Only redirect if not already on login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

/* ── Token Helpers ────────────────────────────────────────── */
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
  return !!getToken();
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
export async function getRanking(
  region: string,
  period: PeriodType = 'CURRENT',
  page: number = 0,
  size: number = 20
): Promise<RankingResponse> {
  const { data } = await api.get<RankingResponse>('/ranking', {
    params: { region, period, page, size },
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

export default api;
