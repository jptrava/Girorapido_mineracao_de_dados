// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import RankingTable from './RankingTable';
import PeriodFilter from './PeriodFilter';
import { DEFAULT_RANKING_FILTERS, type RankingItem } from '../types';

afterEach(cleanup);

describe('PeriodFilter', () => {
  it('oferece só as janelas reais e troca para 7 dias', () => {
    const onChange = vi.fn();
    render(<PeriodFilter value="LAST_30_DAYS" onChange={onChange} />);

    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Últimos 30 Dias', 'Últimos 7 Dias']);
    expect(screen.getByRole('tab', { name: 'Últimos 30 Dias' }).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: 'Últimos 7 Dias' }));
    expect(onChange).toHaveBeenCalledWith('LAST_7_DAYS');
  });
});

describe('RankingTable', () => {
  const items: RankingItem[] = [
    { position: 1, brandModel: 'FIAT STRADA', avgDaysOnMarket: 12.4, salesVolume: 8, avgPrice: 92000 },
    { position: 2, brandModel: 'KIA SOUL', avgDaysOnMarket: null, salesVolume: 0, avgPrice: 70000 },
  ];

  function renderTable() {
    render(
      <RankingTable
        items={items}
        onSelectModel={vi.fn()}
        filters={DEFAULT_RANKING_FILTERS}
        onFiltersChange={vi.fn()}
        page={0}
        totalPages={1}
        onPageChange={vi.fn()}
        currentPeriod="LAST_7_DAYS"
      />
    );
  }

  it('mostra tempo de pátio e volume vendido na janela', () => {
    renderTable();
    const row = screen.getByText('FIAT STRADA').closest('tr')!;

    expect(within(row).getByText('12 dias')).toBeTruthy();
    expect(within(row).getByText('8 vendas')).toBeTruthy();
    expect(within(row).getByText('Alta Saída')).toBeTruthy();
  });

  it('modelo sem venda na janela exibe — e badge neutra', () => {
    renderTable();
    const row = screen.getByText('KIA SOUL').closest('tr')!;

    expect(within(row).getByText('—')).toBeTruthy();
    expect(within(row).getByText('Sem vendas').className).toContain('giro-badge--none');
    expect(within(row).getByText('0 vendas')).toBeTruthy();
  });
});
