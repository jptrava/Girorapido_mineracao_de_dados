import { useState, useRef, useEffect } from 'react';
import type { RankingFilters, GiroFilter, PriceFilter, MinOffersFilter } from '../types';
import {
  GIRO_FILTER_LABELS,
  PRICE_FILTER_LABELS,
  MIN_OFFERS_LABELS,
  DEFAULT_RANKING_FILTERS,
} from '../types';
import { type QuadrantFilter, QUADRANTS } from '../utils/matrixUtils';

interface FilterToolbarProps {
  filters: RankingFilters;
  onFiltersChange: (filters: RankingFilters) => void;
  onPageChange: (page: number) => void;
  activeQuadrant?: QuadrantFilter;
  onClearQuadrant?: () => void;
  brands?: string[];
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

export default function FilterToolbar({
  filters,
  onFiltersChange,
  onPageChange,
  activeQuadrant = 'all',
  onClearQuadrant,
  brands = [],
}: FilterToolbarProps) {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);

  function handleSearch(search: string) {
    onFiltersChange({ ...filters, search });
    onPageChange(0);
  }

  function handleGiroChange(giro: GiroFilter) {
    // Ao escolher pill rápida, limpa custom days
    onFiltersChange({ ...filters, giro, minDaysCustom: null, maxDaysCustom: null });
    onPageChange(0);
  }

  function handlePriceChange(price: PriceFilter) {
    // Ao escolher pill rápida, limpa custom price
    onFiltersChange({ ...filters, price, minPriceCustom: null, maxPriceCustom: null });
    onPageChange(0);
  }

  function handleMinOffersChange(minOffers: MinOffersFilter) {
    onFiltersChange({ ...filters, minOffers });
    onPageChange(0);
  }

  function handleBrandChange(brand: string) {
    onFiltersChange({ ...filters, brand });
    onPageChange(0);
  }

  function handleCustomRangeChange(
    field: 'minPriceCustom' | 'maxPriceCustom' | 'minDaysCustom' | 'maxDaysCustom',
    valStr: string
  ) {
    const val = valStr.trim() === '' ? null : Number(valStr);
    const updated = { ...filters, [field]: isNaN(val as number) ? null : val };
    // Se digitou preço manual, desmarca pill de preço
    if (field === 'minPriceCustom' || field === 'maxPriceCustom') {
      updated.price = 'all';
    }
    // Se digitou dias manual, desmarca pill de giro
    if (field === 'minDaysCustom' || field === 'maxDaysCustom') {
      updated.giro = 'all';
    }
    onFiltersChange(updated);
    onPageChange(0);
  }

  function handleClearAdvanced() {
    onFiltersChange({
      ...filters,
      brand: '',
      minPriceCustom: null,
      maxPriceCustom: null,
      minDaysCustom: null,
      maxDaysCustom: null,
    });
    onPageChange(0);
  }

  function handleClearAll() {
    onFiltersChange(DEFAULT_RANKING_FILTERS);
    onClearQuadrant?.();
    onPageChange(0);
  }

  const hasQuadrantActive = activeQuadrant !== 'all';
  const hasGiroActive = filters.giro !== 'all';
  const hasPriceActive = filters.price !== 'all';
  const hasOffersActive = filters.minOffers !== 'all';
  const hasBrandActive = Boolean(filters.brand && filters.brand.trim().length > 0);
  const hasCustomPriceActive = filters.minPriceCustom != null || filters.maxPriceCustom != null;
  const hasCustomGiroActive = filters.minDaysCustom != null || filters.maxDaysCustom != null;
  const hasSearchActive = Boolean(filters.search && filters.search.trim().length > 0);
  const hasSortActive = filters.sortBy !== null;

  const hasAdvancedFilters = hasBrandActive || hasCustomPriceActive || hasCustomGiroActive;

  const hasAnyFilter =
    hasQuadrantActive ||
    hasGiroActive ||
    hasPriceActive ||
    hasOffersActive ||
    hasBrandActive ||
    hasCustomPriceActive ||
    hasCustomGiroActive ||
    hasSearchActive ||
    hasSortActive;

  return (
    <div className="filter-toolbar">
      {/* Linha 1: Campo de busca + Dropdowns de filtro rápidos + Botão Avançado */}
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
            placeholder="Buscar modelo..."
            value={filters.search}
            onChange={(e) => handleSearch(e.target.value)}
            aria-label="Buscar modelo"
          />
          {filters.search && (
            <button
              type="button"
              className="filter-toolbar__search-clear"
              onClick={() => handleSearch('')}
              aria-label="Limpar busca"
            >
              ✕
            </button>
          )}
        </div>

        <div className="filter-toolbar__dropdowns">
          <FilterDropdown
            label="Giro"
            value={filters.giro}
            options={['all', 'fast', 'normal', 'slow'] as GiroFilter[]}
            labels={GIRO_FILTER_LABELS}
            onChange={handleGiroChange}
          />

          <FilterDropdown
            label="Preço"
            value={filters.price}
            options={['all', 'economy', 'mid', 'premium'] as PriceFilter[]}
            labels={PRICE_FILTER_LABELS}
            onChange={handlePriceChange}
          />

          <FilterDropdown
            label="Ofertas"
            value={filters.minOffers}
            options={['all', 'min5', 'min10'] as MinOffersFilter[]}
            labels={MIN_OFFERS_LABELS}
            onChange={handleMinOffersChange}
            align="right"
          />

          <button
            type="button"
            className={`btn-advanced-toggle ${isAdvancedOpen ? 'btn-advanced-toggle--active' : ''} ${hasAdvancedFilters ? 'btn-advanced-toggle--has-filters' : ''}`}
            onClick={() => setIsAdvancedOpen((prev) => !prev)}
            aria-expanded={isAdvancedOpen}
            title="Abrir filtros avançados e personalizados"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
            </svg>
            <span>Filtros Livres</span>
            {hasAdvancedFilters && <span className="btn-advanced-toggle__dot" />}
          </button>
        </div>
      </div>

      {/* Gaveta de Filtros Avançados / Personalizados */}
      {isAdvancedOpen && (
        <div className="filter-advanced-drawer">
          <div className="filter-advanced-drawer__grid">
            {/* Seletor de Marca / Montadora */}
            <div className="filter-advanced-field">
              <label htmlFor="filter-brand-select" className="filter-advanced-label">
                Marca / Montadora
              </label>
              <select
                id="filter-brand-select"
                className="filter-advanced-select"
                value={filters.brand}
                onChange={(e) => handleBrandChange(e.target.value)}
              >
                <option value="">Todas as Marcas</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Faixa de Preço Livre */}
            <div className="filter-advanced-field">
              <label className="filter-advanced-label">Preço Médio (R$)</label>
              <div className="filter-advanced-range">
                <input
                  type="number"
                  placeholder="Min"
                  className="filter-advanced-input"
                  value={filters.minPriceCustom ?? ''}
                  onChange={(e) => handleCustomRangeChange('minPriceCustom', e.target.value)}
                  step={5000}
                  min={0}
                  aria-label="Preço mínimo em reais"
                />
                <span className="filter-advanced-range-separator">até</span>
                <input
                  type="number"
                  placeholder="Max"
                  className="filter-advanced-input"
                  value={filters.maxPriceCustom ?? ''}
                  onChange={(e) => handleCustomRangeChange('maxPriceCustom', e.target.value)}
                  step={5000}
                  min={0}
                  aria-label="Preço máximo em reais"
                />
              </div>
            </div>

            {/* Faixa de Tempo de Pátio / Giro Livre */}
            <div className="filter-advanced-field">
              <label className="filter-advanced-label">Tempo no Pátio (Dias)</label>
              <div className="filter-advanced-range">
                <input
                  type="number"
                  placeholder="Min"
                  className="filter-advanced-input"
                  value={filters.minDaysCustom ?? ''}
                  onChange={(e) => handleCustomRangeChange('minDaysCustom', e.target.value)}
                  step={1}
                  min={0}
                  aria-label="Mínimo de dias no pátio"
                />
                <span className="filter-advanced-range-separator">até</span>
                <input
                  type="number"
                  placeholder="Max"
                  className="filter-advanced-input"
                  value={filters.maxDaysCustom ?? ''}
                  onChange={(e) => handleCustomRangeChange('maxDaysCustom', e.target.value)}
                  step={1}
                  min={0}
                  aria-label="Máximo de dias no pátio"
                />
              </div>
            </div>
          </div>

          {hasAdvancedFilters && (
            <div className="filter-advanced-drawer__footer">
              <button
                type="button"
                className="btn-clear-advanced"
                onClick={handleClearAdvanced}
              >
                Limpar filtros livres
              </button>
            </div>
          )}
        </div>
      )}

      {/* Linha 2: Pills de filtros ativos + botão limpar */}
      {hasAnyFilter && (
        <div className="filter-toolbar__active">
          <span className="filter-toolbar__active-title">Filtros ativos:</span>

          {hasQuadrantActive && onClearQuadrant && (
            <div className="active-filter-pill active-filter-pill--quadrant">
              <span>{QUADRANTS[activeQuadrant].shortLabel}</span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={onClearQuadrant}
                aria-label="Remover filtro de quadrante"
              >
                ✕
              </button>
            </div>
          )}

          {hasBrandActive && (
            <div className="active-filter-pill">
              <span>Marca: {filters.brand}</span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={() => handleBrandChange('')}
                aria-label="Remover filtro de marca"
              >
                ✕
              </button>
            </div>
          )}

          {hasCustomPriceActive ? (
            <div className="active-filter-pill">
              <span>
                Preço: R$ {filters.minPriceCustom ? Number(filters.minPriceCustom).toLocaleString('pt-BR') : '0'} –{' '}
                {filters.maxPriceCustom ? Number(filters.maxPriceCustom).toLocaleString('pt-BR') : 'ilimitado'}
              </span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={() => onFiltersChange({ ...filters, minPriceCustom: null, maxPriceCustom: null })}
                aria-label="Remover filtro de preço customizado"
              >
                ✕
              </button>
            </div>
          ) : (
            hasPriceActive && (
              <div className="active-filter-pill">
                <span>Preço: {PRICE_FILTER_LABELS[filters.price]}</span>
                <button
                  type="button"
                  className="active-filter-pill__remove"
                  onClick={() => handlePriceChange('all')}
                  aria-label="Remover filtro de preço"
                >
                  ✕
                </button>
              </div>
            )
          )}

          {hasCustomGiroActive ? (
            <div className="active-filter-pill">
              <span>
                Giro: {filters.minDaysCustom ?? 0}d – {filters.maxDaysCustom ? `${filters.maxDaysCustom}d` : 'ilimitado'}
              </span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={() => onFiltersChange({ ...filters, minDaysCustom: null, maxDaysCustom: null })}
                aria-label="Remover filtro de giro customizado"
              >
                ✕
              </button>
            </div>
          ) : (
            hasGiroActive && (
              <div className="active-filter-pill">
                <span>Giro: {GIRO_FILTER_LABELS[filters.giro]}</span>
                <button
                  type="button"
                  className="active-filter-pill__remove"
                  onClick={() => handleGiroChange('all')}
                  aria-label="Remover filtro de giro"
                >
                  ✕
                </button>
              </div>
            )
          )}

          {hasOffersActive && (
            <div className="active-filter-pill">
              <span>Ofertas: {MIN_OFFERS_LABELS[filters.minOffers]}</span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={() => handleMinOffersChange('all')}
                aria-label="Remover filtro de ofertas"
              >
                ✕
              </button>
            </div>
          )}

          {hasSearchActive && (
            <div className="active-filter-pill">
              <span>Busca: "{filters.search}"</span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={() => handleSearch('')}
                aria-label="Remover termo de busca"
              >
                ✕
              </button>
            </div>
          )}

          {hasSortActive && (
            <div className="active-filter-pill">
              <span>Ordenado ({filters.sortDirection})</span>
              <button
                type="button"
                className="active-filter-pill__remove"
                onClick={() => onFiltersChange({ ...filters, sortBy: null, sortDirection: null })}
                aria-label="Remover ordenação"
              >
                ✕
              </button>
            </div>
          )}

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

