// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Oportunidades from './Oportunidades';

const api = vi.hoisted(() => ({
  getOpportunities: vi.fn(),
  getOpportunityCities: vi.fn(),
  getOpportunityBrands: vi.fn(),
  getOpportunityModels: vi.fn(),
}));
vi.mock('../services/api', () => api);
vi.mock('../components/Header', () => ({ default: () => null }));
vi.mock('../components/BackgroundAtmosphere', () => ({ default: () => null }));

const page = (covered: boolean) => ({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, covered });

const renderPage = (url = '/oportunidades') =>
  render(<MemoryRouter initialEntries={[url]}><Oportunidades /></MemoryRouter>);

const models = [
  { normalizedModel: 'FIAT UNO', vehicleYear: 2015, rank: 1, medianDaysOnLot: 9, opportunityCount: 0, bestMargin: null },
  { normalizedModel: 'VOLKSWAGEN POLO', vehicleYear: 2021, rank: 2, medianDaysOnLot: 12, opportunityCount: 3, bestMargin: 18000 },
  { normalizedModel: 'HONDA CIVIC', vehicleYear: 2020, rank: 3, medianDaysOnLot: 14, opportunityCount: 2, bestMargin: 9000 },
];

beforeEach(() => {
  window.scrollBy = vi.fn();
  api.getOpportunityCities.mockResolvedValue([]);
  api.getOpportunityBrands.mockResolvedValue([]);
  api.getOpportunityModels.mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Oportunidades', () => {
  it('diferencia UF sem coleta', async () => {
    api.getOpportunities.mockResolvedValue(page(false));
    renderPage();
    expect(await screen.findByText('Ainda não coletamos anúncios de particular em SP.')).toBeTruthy();
  });

  it('diferencia lista vazia em UF coberta', async () => {
    api.getOpportunities.mockResolvedValue(page(true));
    renderPage();
    expect(await screen.findByText('Nenhuma oportunidade para estes filtros agora.')).toBeTruthy();
  });

  it('erro da API não mostra cards nem dado inventado', async () => {
    api.getOpportunities.mockRejectedValue(new Error('falhou'));
    renderPage();
    expect(await screen.findByText(/Erro ao carregar as oportunidades/)).toBeTruthy();
    expect(screen.queryByRole('article')).toBeNull();
    expect(screen.queryByRole('link', { name: /Ver na OLX/ })).toBeNull();
  });

  it('abre no primeiro modelo com oferta e deixa modelo sem oferta no fim', async () => {
    api.getOpportunityModels.mockResolvedValue(models);
    api.getOpportunities.mockResolvedValue(page(true));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'VOLKSWAGEN POLO 2021' })).toBeTruthy();
    expect(api.getOpportunities).toHaveBeenCalledTimes(1);
    expect(api.getOpportunities.mock.calls[0][2]).toBe(50);
    expect(api.getOpportunities.mock.calls[0][4]).toMatchObject({ normalizedModel: 'VOLKSWAGEN POLO', vehicleYear: 2021 });

    const nav = within(screen.getByRole('navigation', { name: 'Vendem mais rápido' }));
    expect(nav.getAllByRole('button').map((b) => b.textContent?.slice(0, 2))).toEqual(['To', '#2', '#3', '#1']);
  });

  it('clique na coluna troca o modelo; "Todos" volta à lista geral', async () => {
    api.getOpportunityModels.mockResolvedValue(models);
    api.getOpportunities.mockResolvedValue(page(true));
    renderPage();
    await screen.findByRole('heading', { name: 'VOLKSWAGEN POLO 2021' });

    fireEvent.click(screen.getByRole('button', { name: /#3 HONDA CIVIC 2020/ }));
    await waitFor(() => expect(api.getOpportunities.mock.lastCall?.[4]).toMatchObject({ normalizedModel: 'HONDA CIVIC' }));

    fireEvent.click(screen.getByRole('button', { name: /Todos os modelos/ }));
    await waitFor(() => expect(api.getOpportunities.mock.lastCall?.[4]).toBeUndefined());
    expect(api.getOpportunities.mock.lastCall?.[2]).toBe(20);
  });

  it('o link do Ranking abre no modelo e na UF da URL', async () => {
    api.getOpportunityModels.mockResolvedValue(models);
    api.getOpportunities.mockResolvedValue(page(true));
    renderPage('/oportunidades?uf=RJ&modelo=HONDA+CIVIC&ano=2020');

    expect(await screen.findByRole('heading', { name: 'HONDA CIVIC 2020' })).toBeTruthy();
    expect(api.getOpportunities.mock.calls[0][0]).toBe('RJ');
  });
});
