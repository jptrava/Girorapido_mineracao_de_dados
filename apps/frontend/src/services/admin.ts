import axios from 'axios';
import { isJwtExpired } from './api';
import type { PlanId } from '../types';
import type { DailyUsage } from '../components/AdminUsageChart';

/**
 * Cliente do painel admin. Token em chave própria: logar como admin não derruba (nem aproveita)
 * a sessão de lojista. Quem libera de verdade é o backend (/admin/** exige ROLE_ADMIN).
 */
const ADMIN_TOKEN_KEY = 'girorapido_admin_token';

const adminApi = axios.create({ baseURL: '', headers: { 'Content-Type': 'application/json' } });

export const getAdminToken = (): string | null => localStorage.getItem(ADMIN_TOKEN_KEY);
export const removeAdminToken = (): void => localStorage.removeItem(ADMIN_TOKEN_KEY);

export function isAdminAuthenticated(): boolean {
  const token = getAdminToken();
  if (!token) return false;
  if (isJwtExpired(token)) {
    removeAdminToken();
    return false;
  }
  return true;
}

adminApi.interceptors.request.use((config) => {
  const token = getAdminToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

adminApi.interceptors.response.use(
  (response) => response,
  (error) => {
    // Token vencido ou conta sem papel de admin: volta ao login do painel.
    const status = axios.isAxiosError(error) ? error.response?.status : undefined;
    if ((status === 401 || status === 403) && getAdminToken()) {
      removeAdminToken();
      if (!window.location.pathname.startsWith('/painel/login')) window.location.href = '/painel/login';
    }
    return Promise.reject(error);
  },
);

export interface AdminMetrics {
  accounts: {
    total: number; active: number; inactive: number; standardActive: number; ultimateActive: number;
    paid: number; granted: number; new7d: number; new30d: number;
  };
  /** Contas que usaram o ranking (fuso de São Paulo); idleSubscribers = assinatura ativa sem acesso há 14+ dias. */
  usage: {
    activeToday: number; active7d: number; active30d: number; idleSubscribers: number;
    /** Contas que usaram na semana anterior (8 a 14 dias atrás), para comparar com active7d. */
    activePrevious7d: number;
    /** Últimos 30 dias, do mais antigo para hoje; dia sem uso vem com 0. */
    daily: DailyUsage[];
  };
  data: {
    activeListings: number; ghostListings: number; rankedModels: number;
    lastMetricsUpdate: string | null; lastListingSeen: string | null;
  };
}

export interface AdminUser {
  id: string;
  email: string;
  createdAt: string;
  plan: PlanId | null;
  status: string | null;
  source: 'STRIPE' | 'ADMIN' | null;
  currentPeriodEnd: string | null;
  active: boolean;
  /** null = nunca acessou desde que o registro de acesso existe. */
  lastAccessAt: string | null;
  accesses30d: number;
  activeDays30d: number;
}

export type AdminUserSort = 'CREATED' | 'LAST_ACCESS';

export interface AdminUserPage {
  content: AdminUser[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Entra com o login normal e confirma no backend que a conta é admin; senão descarta o token. */
export async function adminLogin(email: string, password: string): Promise<void> {
  const { data } = await adminApi.post<{ token: string }>('/auth/login', { email, password });
  localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
  try {
    await getAdminMetrics();
  } catch (error) {
    removeAdminToken();
    throw error;
  }
}

export function adminLogout(): void {
  removeAdminToken();
  window.location.href = '/painel/login';
}

export async function getAdminMetrics(): Promise<AdminMetrics> {
  return (await adminApi.get<AdminMetrics>('/admin/metrics')).data;
}

export async function getAdminUsers(page: number, size: number, search: string, sort: AdminUserSort): Promise<AdminUserPage> {
  return (await adminApi.get<AdminUserPage>('/admin/users', { params: { page, size, search: search || undefined, sort } })).data;
}

export async function createAdminUser(request: { email: string; password: string; plan: PlanId }): Promise<AdminUser> {
  return (await adminApi.post<AdminUser>('/admin/users', request)).data;
}

export async function setAdminUserActive(id: string, active: boolean): Promise<void> {
  await adminApi.patch(`/admin/users/${id}/active`, { active });
}

export async function setAdminUserPlan(id: string, plan: PlanId): Promise<void> {
  await adminApi.patch(`/admin/users/${id}/plan`, { plan });
}
