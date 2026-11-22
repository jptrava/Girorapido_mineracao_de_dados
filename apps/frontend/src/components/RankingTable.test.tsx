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
  const base = { brand: 'FIAT', newCount: 3, activeCount: 5, medianStockAgeDays: 21.4, rankingScore: 0.3 };
  const items: RankingItem[] = [
    { ...base, position: 1, normalizedModel: 'FIAT STRADA', vehicleYear: 2020, medianDaysOnLot: 12.4, soldCount: 8, medianPriceActive: 92000 },
    { ...base, position: 2, normalizedModel: 'KIA SOUL', vehicleYear: 2015, medianDaysOnLot: null, soldCount: 0, medianPriceActive: 70000 },
    { ...base, position: 3, normalizedModel: 'JEEP RENEGADE', vehicleYear: 0, medianDaysOnLot: 25, soldCount: 2, medianPriceActive: null },
  ];

  function renderTable() {
    const onSelectRow = vi.fn();
    render(
      <RankingTable
        items={items}
        onSelectRow={onSelectRow}
        filters={DEFAULT_RANKING_FILTERS}
        onFiltersChange={vi.fn()}
        page={0}
        totalPages={1}
        onPageChange={vi.fn()}
      />
    );
    return { onSelectRow };
  }

  it('seletor de ordenação do celular aplica coluna e direção e volta ao padrão', () => {
    const onFiltersChange = vi.fn();
    const onPageChange = vi.fn();
    render(
      <RankingTable
        items={items}
        onSelectRow={vi.fn()}
        filters={DEFAULT_RANKING_FILTERS}
        onFiltersChange={onFiltersChange}
        page={2}
        totalPages={3}
        onPageChange={onPageChange}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ordenar lista' }));
    fireEvent.click(screen.getByRole('option', { name: 'Maior preço' }));
    expect(onFiltersChange).toHaveBeenLastCalledWith({ ...DEFAULT_RANKING_FILTERS, sortBy: 'price', sortDirection: 'DESC' });
    expect(onPageChange).toHaveBeenLastCalledWith(0);

    fireEvent.click(screen.getByRole('button', { name: 'Ordenar lista' }));
    fireEvent.click(screen.getByRole('option', { name: 'Ordenar: posição no ranking' }));
    expect(onFiltersChange).toHaveBeenLastCalledWith({ ...DEFAULT_RANKING_FILTERS, sortBy: null, sortDirection: null });
  });

  it('linha modelo + ano: giro mediano, vendidos / novos e estoque', () => {
    renderTable();
    const row = screen.getByText('FIAT STRADA').closest('tr')!;

    expect(within(row).getByText('2020')).toBeTruthy();
    expect(within(row).getByText('12 dias')).toBeTruthy();
    expect(within(row).getByText('Rápido')).toBeTruthy();
    expect(within(row).getByText('8 vendidos / 3 novos')).toBeTruthy();
    expect(within(row).getByText('5 à venda')).toBeTruthy();
  });

  it('sem venda no período exibe — e badge neutra, sem "Poucas vendas"', () => {
    renderTable();
    const row = screen.getByText('KIA SOUL').closest('tr')!;

    expect(within(row).getByText('—')).toBeTruthy();
    expect(within(row).getByText('Sem vendas').className).toContain('giro-badge--none');
    expect(within(row).queryByText('Poucas vendas')).toBeNull();
  });

  it('nível modelo (ano 0), amostra baixa e preço ausente sem valor inventado', () => {
    const { onSelectRow } = renderTable();
    const row = screen.getByText('JEEP RENEGADE').closest('tr')!;

    expect(within(row).getByText('Todos os anos')).toBeTruthy();
    expect(within(row).getByText('Poucas vendas')).toBeTruthy();
    expect(within(row).getByText('—')).toBeTruthy();

    fireEvent.click(row);
    expect(onSelectRow).toHaveBeenCalledWith(expect.objectContaining({ normalizedModel: 'JEEP RENEGADE', vehicleYear: 0 }));
  });

  it('linha com anúncios de particular ganha o atalho, que não abre o detalhe', () => {
    const onSelectRow = vi.fn();
    const onOpenOpportunities = vi.fn();
    render(
      <RankingTable
        items={items}
        onSelectRow={onSelectRow}
        filters={DEFAULT_RANKING_FILTERS}
        onFiltersChange={vi.fn()}
        page={0}
        totalPages={1}
        onPageChange={vi.fn()}
        opportunityCounts={{ 'FIAT STRADA|2020': 3, 'KIA SOUL|2015': 0 }}
        onOpenOpportunities={onOpenOpportunities}
      />
    );

    expect(screen.getAllByRole('button', { name: /de particular/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: '3 de particular' }));
    expect(onOpenOpportunities).toHaveBeenCalledWith(expect.objectContaining({ normalizedModel: 'FIAT STRADA', vehicleYear: 2020 }));
    expect(onSelectRow).not.toHaveBeenCalled();
  });

  it('ao lado do gráfico, o botão o oculta e aciona onToggleExpand', () => {
    const onToggleExpand = vi.fn();
    const { container } = render(
      <RankingTable
        items={items}
        onSelectRow={vi.fn()}
        filters={DEFAULT_RANKING_FILTERS}
        onFiltersChange={vi.fn()}
        page={0}
        totalPages={1}
        onPageChange={vi.fn()}
        onToggleExpand={onToggleExpand}
        isExpanded={false}
      />
    );

    const expandBtn = screen.getByRole('button', { name: 'Ocultar gráfico' });
    expect(expandBtn).toBeTruthy();

    fireEvent.click(expandBtn);
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.table-card--expanded')).toBeNull();
  });

  it('sozinha na tela, oferece "Ver gráfico" e aplica a classe de expandida', () => {
    const { container } = render(
      <RankingTable
        items={items}
        onSelectRow={vi.fn()}
        filters={DEFAULT_RANKING_FILTERS}
        onFiltersChange={vi.fn()}
        page={0}
        totalPages={1}
        onPageChange={vi.fn()}
        onToggleExpand={vi.fn()}
        isExpanded={true}
      />
    );

    expect(screen.getByRole('button', { name: 'Ver gráfico' })).toBeTruthy();
    expect(container.querySelector('.table-card--expanded')).toBeTruthy();
  });
});

