import { useState, useRef, useEffect } from 'react';
import type { RankingFilters, MinSalesFilter } from '../types';
import {
  MIN_SALES_LABELS,
  DEFAULT_RANKING_FILTERS,
  PRICE_PRESETS,
  GIRO_PRESETS,
  YEAR_PRESETS,
} from '../types';
import { type QuadrantFilter, QUADRANTS } from '../utils/matrixUtils';
import CustomSelect from './CustomSelect';
import RangeFilter, { formatRange, rangeLabel, type RangeValue } from './RangeFilter';

interface FilterToolbarProps {
  filters: RankingFilters;
  onFiltersChange: (filters: RankingFilters) => void;
  onPageChange: (page: number) => void;
  activeQuadrant?: QuadrantFilter;
  onClearQuadrant?: () => void;
  brands?: string[];
  /** Nível "Por modelo": o backend ignora o filtro de ano, então ele some da barra. */
  yearFilterDisabled?: boolean;
}

interface FilterDropdownProps<T extends string> {
  label: string;
  value: T;
  options: T[];
  labels: Record<T, string>;
  onChange: (value: T) => void;
  defaultValue?: T;
  align?: 'left' | 'right';
}

function FilterDropdown<T extends string>({
  label,
  value,
  options,
  labels,
  onChange,
  defaultValue = 'all' as T,
  align = 'left',
}: FilterDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const isActive = value !== defaultValue;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="filter-dropdown" ref={containerRef}>
      <button
        type="button"
        className={`filter-dropdown__trigger ${isActive ? 'filter-dropdown__trigger--active' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
      >
        <span className="filter-dropdown__label">
          {label}
          {isActive && (
            <span className="filter-dropdown__active-indicator" title={labels[value]}>
              : {labels[value]}
            </span>
          )}
        </span>
        <svg
          className={`filter-dropdown__chevron ${isOpen ? 'filter-dropdown__chevron--open' : ''}`}
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {isOpen && (
        <div
          className={`filter-dropdown__popover ${align === 'right' ? 'filter-dropdown__popover--right' : ''}`}
          role="menu"
        >
          {options.map((opt) => {
            const isSelected = value === opt;
            return (
              <button
                key={opt}
                type="button"
                className={`filter-dropdown__chip ${isSelected ? 'filter-dropdown__chip--selected' : ''}`}
                onClick={() => {
                  onChange(opt);
                  setIsOpen(false);
                }}
                role="menuitem"
                aria-current={isSelected ? 'true' : undefined}
              >
                {isSelected && (
                  <svg
                    className="filter-dropdown__chip-check"
                    width="10"
                    height="10"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                )}
                {labels[opt]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

const formatPrice = (v: number) =>
  v >= 1000 ? `R$ ${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${v}`;
const formatDays = (v: number) => `${v}d`;

interface ActivePill {
  key: string;
  label: string;
  onRemove: () => void;
  className?: string;
}

export default function FilterToolbar({
  filters,
  onFiltersChange,
  onPageChange,
  activeQuadrant = 'all',
  onClearQuadrant,
  brands = [],
  yearFilterDisabled = false,
}: FilterToolbarProps) {
  function update(patch: Partial<RankingFilters>) {
    onFiltersChange({ ...filters, ...patch });
    onPageChange(0);
  }

  function handleClearAll() {
    onFiltersChange(DEFAULT_RANKING_FILTERS);
    onClearQuadrant?.();
    onPageChange(0);
  }

  const price: RangeValue = { min: filters.minPrice, max: filters.maxPrice };
  const days: RangeValue = { min: filters.minDays, max: filters.maxDays };
  const year: RangeValue = { min: filters.minYear, max: filters.maxYear };

  const pills: ActivePill[] = [];
  if (activeQuadrant !== 'all' && onClearQuadrant) {
    pills.push({
      key: 'quadrant',
      label: QUADRANTS[activeQuadrant].shortLabel,
      onRemove: onClearQuadrant,
      className: 'active-filter-pill--quadrant',
    });
  }
  if (filters.city) pills.push({ key: 'city', label: `Cidade: ${filters.city}`, onRemove: () => update({ city: '' }) });
  if (filters.brand) pills.push({ key: 'brand', label: `Marca: ${filters.brand}`, onRemove: () => update({ brand: '' }) });
  if (formatRange(price)) {
    pills.push({ key: 'price', label: `Preço: ${rangeLabel(price, PRICE_PRESETS, formatPrice)}`, onRemove: () => update({ minPrice: null, maxPrice: null }) });
  }
  if (formatRange(days)) {
    pills.push({ key: 'days', label: `Giro: ${rangeLabel(days, GIRO_PRESETS, formatDays)}`, onRemove: () => update({ minDays: null, maxDays: null }) });
  }
  if (!yearFilterDisabled && formatRange(year)) {
    pills.push({ key: 'year', label: `Ano: ${rangeLabel(year, YEAR_PRESETS)}`, onRemove: () => update({ minYear: null, maxYear: null }) });
  }
  if (filters.minSales !== 'all') {
    pills.push({ key: 'sales', label: `Vendas: ${MIN_SALES_LABELS[filters.minSales]}`, onRemove: () => update({ minSales: 'all' }) });
  }
  if (filters.search.trim()) pills.push({ key: 'search', label: `Busca: "${filters.search}"`, onRemove: () => update({ search: '' }) });
  if (filters.sortBy) {
    pills.push({ key: 'sort', label: `Ordenado (${filters.sortDirection})`, onRemove: () => update({ sortBy: null, sortDirection: null }) });
  }

  return (
    <div className="filter-toolbar">
      <div className="filter-toolbar__row">
        <div className="filter-toolbar__search">
          <span className="filter-toolbar__search-icon" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            type="text"
            className="filter-toolbar__search-input"
            placeholder="Buscar modelo ou ano (ex: Kwid 2025)..."
            value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
            aria-label="Buscar modelo ou ano"
          />
          {filters.search && (
            <button
              type="button"
              className="filter-toolbar__search-clear"
              onClick={() => update({ search: '' })}
              aria-label="Limpar busca"
            >
              ✕
            </button>
          )}
        </div>

        <div className="filter-toolbar__dropdowns">
          <CustomSelect
            variant="toolbar"
            value={filters.brand}
            options={brands.map((b) => ({ value: b, label: b }))}
            onChange={(brand) => update({ brand })}
            allLabel="Todas as marcas"
            ariaLabel="Marca"
          />

          <RangeFilter
            label="Preço"
            unit="R$"
            value={price}
            presets={PRICE_PRESETS}
            onChange={({ min, max }) => update({ minPrice: min, maxPrice: max })}
            format={formatPrice}
            step={5000}
          />

          <RangeFilter
            label="Giro"
            unit="dias"
            value={days}
            presets={GIRO_PRESETS}
            onChange={({ min, max }) => update({ minDays: min, maxDays: max })}
            format={formatDays}
          />

          {!yearFilterDisabled && (
            <RangeFilter
              label="Ano"
              value={year}
              presets={YEAR_PRESETS}
              onChange={({ min, max }) => update({ minYear: min, maxYear: max })}
              align="right"
            />
          )}

          <FilterDropdown
            label="Vendas"
            value={filters.minSales}
            options={['all', 'min5', 'min10'] as MinSalesFilter[]}
            labels={MIN_SALES_LABELS}
            onChange={(minSales) => update({ minSales })}
            align="right"
          />
        </div>
      </div>

      {pills.length > 0 && (
        <div className="filter-toolbar__active">
          <span className="filter-toolbar__active-title">Filtros ativos:</span>

          {pills.map((pill) => (
            <div key={pill.key} className={`active-filter-pill ${pill.className ?? ''}`}>
              <span>{pill.label}</span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={pill.onRemove}
                aria-label={`Remover filtro ${pill.label}`}
              >
                ✕
              </button>
            </div>
          ))}

          <button
            type="button"
            className="btn-clear-filters"
            onClick={handleClearAll}
            aria-label="Limpar todos os filtros"
          >
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}
