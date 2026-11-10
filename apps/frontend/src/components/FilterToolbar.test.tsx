// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import FilterToolbar from './FilterToolbar';
import RangeFilter, { formatRange, rangeLabel } from './RangeFilter';
import { DEFAULT_RANKING_FILTERS, GIRO_PRESETS, PRICE_PRESETS, type RankingFilters } from '../types';
import { toRankingParams } from '../services/api';

afterEach(cleanup);

function renderToolbar(filters: Partial<RankingFilters> = {}) {
  const onFiltersChange = vi.fn();
  const onPageChange = vi.fn();
  render(
    <FilterToolbar
      filters={{ ...DEFAULT_RANKING_FILTERS, ...filters }}
      onFiltersChange={onFiltersChange}
      onPageChange={onPageChange}
      brands={['FIAT', 'HONDA']}
    />
  );
  return { onFiltersChange, onPageChange };
}

describe('formatRange', () => {
  it('formata faixas completas, abertas e vazias', () => {
    expect(formatRange({ min: 1, max: 2 })).toBe('1 – 2');
    expect(formatRange({ min: 1, max: null })).toBe('≥ 1');
    expect(formatRange({ min: null, max: 2 })).toBe('≤ 2');
    expect(formatRange({ min: null, max: null })).toBe('');
  });
});

describe('GIRO_PRESETS', () => {
  it('cobre qualquer média de dias sem lacunas entre as faixas', () => {
    const fits = (d: number) =>
      GIRO_PRESETS.filter((p) => (p.min == null || d >= p.min) && (p.max == null || d <= p.max)).length;
    for (const d of [0, 15, 15.01, 15.5, 29.99, 30, 30.01, 30.4, 120]) {
      expect(fits(d), `média ${d}`).toBe(1);
    }
  });

  it('rangeLabel usa o rótulo do atalho ou formata a faixa livre', () => {
    expect(rangeLabel({ min: 30.01, max: null }, GIRO_PRESETS)).toBe('Lento (mais de 30 dias)');
    expect(rangeLabel({ min: 10, max: 20 }, GIRO_PRESETS)).toBe('10 – 20');
  });
});

describe('RangeFilter', () => {
  it('preset preenche mínimo e máximo', () => {
    const onChange = vi.fn();
    render(<RangeFilter label="Preço" value={{ min: null, max: null }} presets={PRICE_PRESETS} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /Preço/ }));
    fireEvent.click(screen.getByRole('button', { name: 'R$ 50k – 80k' }));

    expect(onChange).toHaveBeenCalledWith({ min: 50000, max: 80000 });
  });

  it('valor digitado substitui o lado editado e mantém o outro', () => {
    const onChange = vi.fn();
    render(<RangeFilter label="Preço" value={{ min: 50000, max: 80000 }} presets={PRICE_PRESETS} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /Preço/ }));
    fireEvent.change(screen.getByLabelText('Preço máximo'), { target: { value: '70000' } });
    expect(onChange).toHaveBeenLastCalledWith({ min: 50000, max: 70000 });

    fireEvent.change(screen.getByLabelText('Preço mínimo'), { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith({ min: null, max: 80000 });
  });

  it('clicar no preset já ativo limpa a faixa', () => {
    const onChange = vi.fn();
    render(<RangeFilter label="Preço" value={{ min: 50000, max: 80000 }} presets={PRICE_PRESETS} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: /Preço/ }));
    fireEvent.click(screen.getByRole('button', { name: 'R$ 50k – 80k' }));

    expect(onChange).toHaveBeenCalledWith({ min: null, max: null });
  });
});

describe('FilterToolbar', () => {
  it('sem filtros não mostra pills', () => {
    renderToolbar();
    expect(screen.queryByText('Filtros ativos:')).toBeNull();
  });

  it('seleciona marca e volta para a primeira página', () => {
    const { onFiltersChange, onPageChange } = renderToolbar();

    fireEvent.click(screen.getByLabelText('Marca'));
    fireEvent.click(screen.getByRole('option', { name: 'HONDA' }));

    expect(onFiltersChange).toHaveBeenCalledWith({ ...DEFAULT_RANKING_FILTERS, brand: 'HONDA' });
    expect(onPageChange).toHaveBeenCalledWith(0);
  });

  it('mostra uma pill por filtro ativo e remove individualmente', () => {
    const filters = { city: 'Campinas', brand: 'HONDA', minPrice: 45000, maxPrice: 70000, minYear: 2020 };
    const { onFiltersChange } = renderToolbar(filters);

    expect(screen.getByText('Cidade: Campinas')).toBeTruthy();
    expect(screen.getByText('Marca: HONDA')).toBeTruthy();
    expect(screen.getByText('Preço: R$ 45 mil – R$ 70 mil')).toBeTruthy();
    expect(screen.getByText('Ano: ≥ 2020')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Remover filtro Preço: R$ 45 mil – R$ 70 mil'));

    expect(onFiltersChange).toHaveBeenCalledWith({
      ...DEFAULT_RANKING_FILTERS,
      ...filters,
      minPrice: null,
      maxPrice: null,
    });
  });

  it('faixa igual a um atalho mostra o rótulo do atalho', () => {
    renderToolbar({ minPrice: 50000, maxPrice: 80000, minDays: 15.01, maxDays: 30 });

    expect(screen.getByText('Preço: R$ 50k – 80k')).toBeTruthy();
    expect(screen.getByText('Dias para vender: Normal (15 a 30 dias)')).toBeTruthy();
  });

  it('limpar filtros reseta tudo para o padrão', () => {
    const { onFiltersChange } = renderToolbar({ city: 'Campinas', brand: 'FIAT', minDays: 16, maxDays: 30 });

    fireEvent.click(screen.getByLabelText('Limpar todos os filtros'));

    expect(onFiltersChange).toHaveBeenCalledWith(DEFAULT_RANKING_FILTERS);
  });
});

describe('toRankingParams', () => {
  it('omite filtros vazios', () => {
    expect(toRankingParams(DEFAULT_RANKING_FILTERS)).toEqual({});
  });

  it('serializa filtros combinados', () => {
    expect(
      toRankingParams({
        ...DEFAULT_RANKING_FILTERS,
        city: 'Campinas',
        brand: 'HONDA',
        minPrice: 50000,
        maxYear: 2024,
        minSales: 'min5',
        search: '  civic ',
      })
    ).toEqual({ city: 'Campinas', brand: 'HONDA', minPrice: 50000, maxYear: 2024, minSales: 5, search: 'civic' });
  });
});
