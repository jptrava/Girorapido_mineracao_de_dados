import { useRef, useEffect } from 'react';
import type { RankingItem, RankingRowKey, RankingFilters, SortColumn, SortDirection } from '../types';
import { DEFAULT_RANKING_FILTERS } from '../types';
import Pagination from './Pagination';
import FilterToolbar from './FilterToolbar';
import CustomSelect from './CustomSelect';
import {
  type QuadrantFilter,
  formatBRL,
  rowKey,
  rowLabel,
} from '../utils/matrixUtils';

/** Abaixo disso o giro é estatisticamente frágil: a linha recebe a tag "Poucas vendas". */
const LOW_SAMPLE_SALES = 3;

interface RankingTableProps {
  items: RankingItem[];
  onSelectRow: (row: RankingRowKey) => void;
  /** rowKey() da linha destacada (sincronizado com a matriz). */
  hoveredKey?: string | null;
  onHoverKey?: (key: string | null) => void;
  activeFilter?: QuadrantFilter;
  onClearFilter?: () => void;
  filters: RankingFilters;
  onFiltersChange: (filters: RankingFilters) => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  brands?: string[];
  /** Nível "Por modelo": o filtro de ano não se aplica. */
  yearFilterDisabled?: boolean;
  /** Anúncios de particular por rowKey(); linha com anúncios ganha o atalho para Oportunidades. */
  opportunityCounts?: Record<string, number>;
  onOpenOpportunities?: (row: RankingRowKey) => void;
  /** Lista sozinha na tela (gráfico oculto). */
  isExpanded?: boolean;
  /** Mostra ou oculta o gráfico ao lado da lista. */
  onToggleExpand?: () => void;
}

function getPositionClass(position: number): string {
  if (position === 1) return 'position-badge position-badge--1';
  if (position === 2) return 'position-badge position-badge--2';
  if (position === 3) return 'position-badge position-badge--3';
  return 'position-badge position-badge--default';
}

function getGiroStatus(days: number | null | undefined): { label: string; className: string } {
  if (days == null) return { label: 'Sem vendas', className: 'giro-badge--none' };
  if (days <= 15) return { label: 'Rápido', className: 'giro-badge--fast' };
  if (days <= 30) return { label: 'Normal', className: 'giro-badge--normal' };
  return { label: 'Lento', className: 'giro-badge--slow' };
}

/** Retorna o ícone de ordenação baseado na coluna e estado atual. */
function SortIcon({ col, sortBy, sortDirection }: { col: SortColumn; sortBy: SortColumn | null; sortDirection: SortDirection }) {
  if (sortBy !== col) return <span className="th-sort-icon th-sort-icon--idle" aria-hidden="true">⇅</span>;
  if (sortDirection === 'ASC')  return <span className="th-sort-icon th-sort-icon--active" aria-hidden="true">▲</span>;
  if (sortDirection === 'DESC') return <span className="th-sort-icon th-sort-icon--active" aria-hidden="true">▼</span>;
  return <span className="th-sort-icon th-sort-icon--idle" aria-hidden="true">⇅</span>;
}

/** Gira entre ASC → DESC → null (padrão) a cada clique. */
function nextSort(col: SortColumn, currentCol: SortColumn | null, currentDir: SortDirection): { sortBy: SortColumn | null; sortDirection: SortDirection } {
  if (currentCol !== col) return { sortBy: col, sortDirection: 'ASC' };
  if (currentDir === 'ASC')  return { sortBy: col, sortDirection: 'DESC' };
  return { sortBy: null, sortDirection: null };
}

/** Ordenações do seletor do celular, onde o cabeçalho da tabela some. Valor = "coluna:direção". */
const MOBILE_SORT_OPTIONS = [
  { value: 'days:ASC', label: 'Menos dias para vender' },
  { value: 'days:DESC', label: 'Mais dias para vender' },
  { value: 'price:ASC', label: 'Menor preço' },
  { value: 'price:DESC', label: 'Maior preço' },
  { value: 'sales:DESC', label: 'Mais vendidos' },
  { value: 'stock:DESC', label: 'Maior estoque' },
  { value: 'model:ASC', label: 'Modelo (A–Z)' },
];

/** Verifica se algum filtro está ativo (diferente do padrão). */
function hasActiveFilters(filters: RankingFilters): boolean {
  return (Object.keys(DEFAULT_RANKING_FILTERS) as (keyof RankingFilters)[]).some(
    (key) => filters[key] !== DEFAULT_RANKING_FILTERS[key]
  );
}

export default function RankingTable({
  items,
  onSelectRow,
  hoveredKey,
  onHoverKey,
  activeFilter = 'all',
  onClearFilter,
  filters,
  onFiltersChange,
  page,
  totalPages,
  onPageChange,
  brands = [],
  yearFilterDisabled = false,
  opportunityCounts = {},
  onOpenOpportunities,
  isExpanded = false,
  onToggleExpand,
}: RankingTableProps) {
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll preciso para a linha sem cortar no cabeçalho sticky ou na borda inferior
  useEffect(() => {
    if (!hoveredKey) return;
    const targetRow = rowRefs.current[hoveredKey];
    const container = scrollContainerRef.current;
    // Hover vindo da própria lista: rolar move outra linha para baixo do cursor e gera loop.
    if (!targetRow || !container || container.matches(':hover')) return;

    const rowRect = targetRow.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    const headerOffset = 48;
    const bottomOffset = 24;

    if (rowRect.top < containerRect.top + headerOffset) {
      container.scrollBy({ top: rowRect.top - (containerRect.top + headerOffset), behavior: 'smooth' });
    } else if (rowRect.bottom > containerRect.bottom - bottomOffset) {
      container.scrollBy({ top: rowRect.bottom - (containerRect.bottom - bottomOffset), behavior: 'smooth' });
    }
  }, [hoveredKey]);

  /* ── Handlers ─────────────────────────────────────────────── */

  function handleSort(col: SortColumn) {
    const { sortBy, sortDirection } = nextSort(col, filters.sortBy, filters.sortDirection);
    onFiltersChange({ ...filters, sortBy, sortDirection });
    onPageChange(0);
  }

  function handleMobileSort(value: string) {
    const [col, dir] = value.split(':') as [SortColumn, SortDirection];
    onFiltersChange({ ...filters, sortBy: value ? col : null, sortDirection: value ? dir : null });
    onPageChange(0);
  }

  function clearAllFilters() {
    onFiltersChange(DEFAULT_RANKING_FILTERS);
    onClearFilter?.();
    onPageChange(0);
  }

  const activeFilters = hasActiveFilters(filters);
  const hasAnyFilter = activeFilters || activeFilter !== 'all';

  return (
    <div className={`table-card ${isExpanded ? 'table-card--expanded' : ''}`} id="ranking-section">
      <div className="table-card__header">
        {/* Título */}
        <div className="table-card__title-row">
          <div>
            <h2 className="table-card__title">Lista de Veículos</h2>
          </div>

          {onToggleExpand && (
            <button type="button" className="btn btn--ghost btn--sm" onClick={onToggleExpand}>
              {isExpanded ? 'Ver gráfico' : 'Ocultar gráfico'}
            </button>
          )}
        </div>

        {/* Toolbar de Filtros moderna e compacta */}
        <FilterToolbar
          filters={filters}
          onFiltersChange={onFiltersChange}
          onPageChange={onPageChange}
          activeQuadrant={activeFilter}
          onClearQuadrant={onClearFilter}
          brands={brands}
          yearFilterDisabled={yearFilterDisabled}
        />

        <div className="table-card__sort-mobile">
          <CustomSelect
            variant="toolbar"
            value={filters.sortBy ? `${filters.sortBy}:${filters.sortDirection}` : ''}
            options={MOBILE_SORT_OPTIONS}
            onChange={handleMobileSort}
            allLabel="Ordenar: posição no ranking"
            ariaLabel="Ordenar lista"
          />
        </div>
      </div>

      <div className="table-scroll-container" ref={scrollContainerRef}>
        {items.length === 0 ? (
          <div className="table-empty-filtered">
            <p className="table-empty-filtered__title">Nenhum veículo encontrado</p>
            <p className="table-empty-filtered__desc">
              Nenhum veículo encontrado para os filtros selecionados. Tente ajustar os parâmetros.
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                className="table-empty-filtered__reset-btn"
                onClick={clearAllFilters}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <table className="table" id="ranking-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>#</th>
                <th
                  className="th-sortable"
                  onClick={() => handleSort('model')}
                  aria-sort={filters.sortBy === 'model' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                >
                  Modelo <SortIcon col="model" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  onClick={() => handleSort('days')}
                  aria-sort={filters.sortBy === 'days' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                  title="Quantos dias, em geral, o carro fica anunciado até ser vendido"
                >
                  Dias para Vender <SortIcon col="days" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  style={{ textAlign: 'right' }}
                  onClick={() => handleSort('price')}
                  aria-sort={filters.sortBy === 'price' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                  title="Preço mais comum dos anúncios no ar: metade anuncia abaixo, metade acima"
                >
                  Preço de Mercado <SortIcon col="price" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  onClick={() => handleSort('sales')}
                  aria-sort={filters.sortBy === 'sales' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                  title="Carros vendidos e novos anúncios no período"
                >
                  Vendidos / Novos <SortIcon col="sales" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  onClick={() => handleSort('stock')}
                  aria-sort={filters.sortBy === 'stock' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                  title="Anúncios no ar agora"
                >
                  Estoque <SortIcon col="stock" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const key = rowKey(item);
                const status = getGiroStatus(item.medianDaysOnLot);
                const isHovered = hoveredKey === key;
                const lowSample = item.soldCount > 0 && item.soldCount < LOW_SAMPLE_SALES;
                const opportunities = opportunityCounts[key] ?? 0;

                return (
                  <tr
                    key={key}
                    ref={(el) => { rowRefs.current[key] = el; }}
                    className={isHovered ? 'table-row--highlighted' : ''}
                    onClick={() => onSelectRow(item)}
                    onMouseEnter={() => onHoverKey?.(key)}
                    onMouseLeave={() => onHoverKey?.(null)}
                    title={`Ver detalhes e concorrência de ${rowLabel(item)}`}
                  >
                    <td className="table__cell--position">
                      <span className={getPositionClass(item.position)}>
                        {item.position}
                      </span>
                    </td>
                    <td className="table__cell--model">
                      <div className="table__model-cell">
                        <span className="model-name">{item.normalizedModel}</span>
                        <span className="year-badge">{item.vehicleYear || 'Todos os anos'}</span>
                        {onOpenOpportunities && opportunities > 0 && (
                          <button
                            type="button"
                            className="link-btn"
                            title={`Ver anúncios de particular de ${rowLabel(item)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenOpportunities(item);
                            }}
                          >
                            {opportunities} de particular
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="table__cell--giro">
                      <div className="table__giro-cell">
                        <span className="giro-days">
                          {item.medianDaysOnLot != null ? `${Math.round(item.medianDaysOnLot)} dias` : '—'}
                        </span>
                        <span className={`giro-badge ${status.className}`}>
                          {status.label}
                        </span>
                        {lowSample && (
                          <span className="giro-badge giro-badge--none" title={`Menos de ${LOW_SAMPLE_SALES} vendas no período`}>
                            Poucas vendas
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="table__cell--price" data-label="Preço de mercado" style={{ textAlign: 'right' }}>
                      <span className="price-value">
                        {item.medianPriceActive != null ? formatBRL(item.medianPriceActive) : '—'}
                      </span>
                    </td>
                    <td className="table__cell--sales">
                      <span className="sample-value">
                        {item.soldCount} {item.soldCount === 1 ? 'vendido' : 'vendidos'} / {item.newCount}{' '}
                        {item.newCount === 1 ? 'novo' : 'novos'}
                      </span>
                    </td>
                    <td className="table__cell--stock">
                      <span className="sample-value">
                        {item.activeCount} à venda
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="table-card__footer">
        <Pagination
          page={page}
          totalPages={totalPages}
          onPageChange={onPageChange}
        />
      </div>
    </div>
  );
}

