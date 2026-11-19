// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { RankingResponse } from '../types';

const api = vi.hoisted(() => ({
  getRanking: vi.fn(),
  getRankingOverview: vi.fn(async () => ({
    rowCount: 0, activeCount: 0, newCount: 0, soldCount: 0,
    weightedAvgDaysOnLot: null, weightedAvgPriceActive: null, top: null, matrix: [],
  })),
  getCities: vi.fn(async () => []),
  getBrands: vi.fn(async () => []),
  getRankingDetail: vi.fn(),
  getOpportunityModels: vi.fn(async () => []),
  getSubscription: vi.fn(async () => ({ status: 'active', canResubscribe: false, currentPeriodEnd: null, plan: 'ULTIMATE', opportunities: true })),
  logout: vi.fn(),
}));
vi.mock('../services/api', () => api);
vi.mock('../components/Header', () => ({ default: () => null }));

import DashboardPage from './Dashboard';

const Dashboard = () => <MemoryRouter><DashboardPage /></MemoryRouter>;

// jsdom não implementa matchMedia (usado pela UI para prefers-reduced-motion).
window.matchMedia ??= ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as typeof window.matchMedia;

function response(model: string): RankingResponse {
  return {
    content: [{
      position: 1, normalizedModel: model, brand: 'X', vehicleYear: 2020, medianDaysOnLot: 10,
      medianPriceActive: 80000, soldCount: 5, newCount: 2, activeCount: 4, medianStockAgeDays: 12, rankingScore: 0.3,
    }],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  };
}

/** Promise resolvida manualmente, para controlar a ordem de chegada das respostas. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => api.getRanking.mockReset());
afterEach(cleanup);

describe('Dashboard – requisições do ranking', () => {
  it('descarta resposta antiga que chega depois da mais nova', async () => {
    const first = deferred<RankingResponse>();
    const second = deferred<RankingResponse>();
    api.getRanking.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);

    render(<Dashboard />);
    await waitFor(() => expect(api.getRanking).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole('tab', { name: 'Últimos 7 Dias' }));
    await waitFor(() => expect(api.getRanking).toHaveBeenCalledTimes(2));

    await act(async () => second.resolve(response('MODELO NOVO')));
    await act(async () => first.resolve(response('MODELO ANTIGO')));

    expect(screen.getAllByText('MODELO NOVO').length).toBeGreaterThan(0);
    expect(screen.queryByText('MODELO ANTIGO')).toBeNull();
  });

  it('digitação em sequência gera uma única requisição com o valor final', async () => {
    api.getRanking.mockResolvedValue(response('FIAT STRADA'));
    render(<Dashboard />);
    const input = await screen.findByLabelText('Buscar modelo ou ano');
    const callsBefore = api.getRanking.mock.calls.length;

    for (const value of ['c', 'ci', 'civ', 'civic']) {
      fireEvent.change(input, { target: { value } });
    }

    const lastFilters = () => api.getRanking.mock.calls[api.getRanking.mock.calls.length - 1]?.[4];
    await waitFor(() => expect(lastFilters()).toMatchObject({ search: 'civic' }));
    const searches = api.getRanking.mock.calls.slice(callsBefore).map((call) => call[4].search);
    expect(searches.filter((s) => s !== '')).toEqual(['civic']);
  });

  it('alternador "Por modelo" pede o nível model para a tabela e o overview', async () => {
    api.getRanking.mockResolvedValue(response('FIAT STRADA'));
    render(<Dashboard />);
    await screen.findAllByText('FIAT STRADA');

    fireEvent.click(screen.getByRole('tab', { name: 'Por modelo' }));

    const lastArgs = (calls: unknown[][]) => calls[calls.length - 1] ?? [];
    await waitFor(() => expect(lastArgs(api.getRanking.mock.calls)[5]).toBe('model'));
    await waitFor(() => expect(lastArgs(api.getRankingOverview.mock.calls as unknown[][])[3]).toBe('model'));
  });

  it('abre só com a lista; o gráfico aparece e some pelo botão', async () => {
    api.getRanking.mockResolvedValue(response('FIAT STRADA'));
    render(<Dashboard />);
    await screen.findAllByText('FIAT STRADA');

    expect(screen.getByText('Lista de Veículos')).toBeTruthy();
    expect(screen.queryByText('Radar de Mercado')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ver gráfico' }));
    expect(await screen.findByText('Radar de Mercado')).toBeTruthy();
    expect(screen.getByText('Lista de Veículos')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Ocultar gráfico' }));
    await waitFor(() => {
      expect(screen.queryByText('Radar de Mercado')).toBeNull();
    });
  });
});

