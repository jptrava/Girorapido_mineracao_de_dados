// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import AdminPanel from './AdminPanel';

const admin = vi.hoisted(() => ({
  getAdminMetrics: vi.fn(),
  getAdminUsers: vi.fn(),
  adminLogout: vi.fn(),
  createAdminUser: vi.fn(),
  setAdminUserActive: vi.fn(),
  setAdminUserPlan: vi.fn(),
}));
vi.mock('../services/admin', () => admin);

const metrics = {
  accounts: { total: 3, active: 2, inactive: 1, standardActive: 1, ultimateActive: 1, paid: 2, granted: 1, new7d: 0, new30d: 1 },
  usage: {
    activeToday: 1, active7d: 2, active30d: 3, idleSubscribers: 1, activePrevious7d: 5,
    daily: [{ day: '2026-11-21', users: 0 }, { day: '2026-11-22', users: 2 }, { day: '2026-11-23', users: 1 }],
  },
  data: { activeListings: 10, ghostListings: 0, rankedModels: 5, lastMetricsUpdate: null, lastListingSeen: null },
};

const user = (email: string, lastAccessAt: string | null, accesses30d: number, activeDays30d: number) => ({
  id: email, email, createdAt: '2026-10-01T12:00:00Z', plan: 'STANDARD', status: 'active', source: 'STRIPE',
  currentPeriodEnd: null, active: true, lastAccessAt, accesses30d, activeDays30d,
});

const page = (content: unknown[]) => ({ content, page: 0, size: 15, totalElements: content.length, totalPages: 1 });

beforeEach(() => {
  admin.getAdminMetrics.mockResolvedValue(metrics);
  admin.getAdminUsers.mockResolvedValue(page([
    user('ativa@loja.com', new Date().toISOString(), 5, 2),
    user('parada@loja.com', new Date(Date.now() - 20 * 86_400_000).toISOString(), 0, 0),
    user('nunca@loja.com', null, 0, 0),
  ]));
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('AdminPanel – uso das contas', () => {
  it('mostra os cards de uso e o último acesso de cada conta', async () => {
    render(<AdminPanel />);

    expect(await screen.findByText('Usaram hoje')).toBeTruthy();
    expect(screen.getByText('▼ −3 vs semana anterior')).toBeTruthy();
    expect(screen.getByText('Assinantes parados')).toBeTruthy();

    const row = (email: string) => within(screen.getByText(email).closest('tr')!);
    expect(row('ativa@loja.com').getByText(/^hoje, /)).toBeTruthy();
    expect(row('ativa@loja.com').getByText('5 acessos · 2 dias')).toBeTruthy();
    expect(row('parada@loja.com').getByText('há 20 dias')).toBeTruthy();
    expect(row('nunca@loja.com').getByText('Nunca')).toBeTruthy();
  });

  it('ordenar por último acesso pede a lista nessa ordem, da primeira página', async () => {
    render(<AdminPanel />);
    await screen.findByText('ativa@loja.com');
    expect(admin.getAdminUsers).toHaveBeenLastCalledWith(0, 15, '', 'CREATED');

    fireEvent.click(screen.getByRole('tab', { name: 'Último acesso' }));

    await waitFor(() => expect(admin.getAdminUsers).toHaveBeenLastCalledWith(0, 15, '', 'LAST_ACCESS'));
  });

  it('gráfico mostra o dia ao passar o mouse e a divisão por plano', async () => {
    render(<AdminPanel />);
    const bar = await screen.findByRole('button', { name: '22 de novembro: 2 contas' });

    fireEvent.mouseEnter(bar);
    expect(within(screen.getByRole('status')).getByText('2 contas')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Padrão: 1, Ultimate: 1, Sem assinatura ativa: 1' })).toBeTruthy();
  });

  it('formulário de nova conta só aparece pelo botão', async () => {
    render(<AdminPanel />);
    await screen.findByText('Usaram hoje');
    expect(screen.queryByLabelText('E-mail')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Nova conta' }));
    expect(screen.getByLabelText('E-mail')).toBeTruthy();
  });
});
