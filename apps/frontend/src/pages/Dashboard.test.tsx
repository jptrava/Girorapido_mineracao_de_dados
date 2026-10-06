// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { RankingResponse } from '../types';

const api = vi.hoisted(() => ({
  getRanking: vi.fn(),
  getRankingOverview: vi.fn(async () => []),
  getCities: vi.fn(async () => []),
  getBrands: vi.fn(async () => []),
  getRankingDetail: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('../services/api', () => api);

import Dashboard from './Dashboard';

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
    content: [{ position: 1, brandModel: model, avgDaysOnMarket: 10, salesVolume: 5, avgPrice: 80000 }],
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
    const input = await screen.findByLabelText('Buscar modelo');
    const callsBefore = api.getRanking.mock.calls.length;

    for (const value of ['c', 'ci', 'civ', 'civic']) {
      fireEvent.change(input, { target: { value } });
    }

    const lastFilters = () => api.getRanking.mock.calls[api.getRanking.mock.calls.length - 1]?.[4];
    await waitFor(() => expect(lastFilters()).toMatchObject({ search: 'civic' }));
    const searches = api.getRanking.mock.calls.slice(callsBefore).map((call) => call[4].search);
    expect(searches.filter((s) => s !== '')).toEqual(['civic']);
  });
});
