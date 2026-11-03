import { useRef, useEffect } from 'react';
import type { RankingItem, RankingRowKey, PeriodType, RankingFilters, SortColumn, SortDirection } from '../types';
import {
  PERIOD_LABELS,
  DEFAULT_RANKING_FILTERS,
} from '../types';
import Pagination from './Pagination';
import FilterToolbar from './FilterToolbar';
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
  totalElements?: number;
  currentPeriod?: PeriodType;
  brands?: string[];
  /** Nível "Por modelo": o filtro de ano não se aplica. */
  yearFilterDisabled?: boolean;
  isExpanded?: boolean;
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
  if (days <= 15) return { label: 'Alta Saída', className: 'giro-badge--fast' };
  if (days <= 30) return { label: 'Giro Normal', className: 'giro-badge--normal' };
  return { label: 'Giro Lento', className: 'giro-badge--slow' };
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
  totalElements,
  currentPeriod,
  brands = [],
  yearFilterDisabled = false,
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
            <p className="table-card__subtitle">
              {items.length} {items.length === 1 ? 'linha exibida' : 'linhas exibidas'}
              {currentPeriod && ` · ${PERIOD_LABELS[currentPeriod]}`}
              {totalElements ? ` de ${totalElements} no total` : ''}
            </p>
          </div>

          {onToggleExpand && (
            <div className="card-action-group">
              <button
                type="button"
                className={`card-action-btn card-action-btn--hide-mobile ${isExpanded ? 'card-action-btn--active' : ''}`}
                onClick={onToggleExpand}
                title={isExpanded ? 'Restaurar visualização (Esc)' : 'Maximizar no Dashboard'}
                aria-label={isExpanded ? 'Restaurar visualização' : 'Maximizar no Dashboard'}
              >
                {isExpanded ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" y1="3" x2="14" y2="10" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                  </svg>
                )}
              </button>
            </div>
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
                  title="Vendas e novos anúncios no período: mais entradas que vendas = oferta crescendo"
                >
                  Vendas × Entradas <SortIcon col="sales" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  onClick={() => handleSort('stock')}
                  aria-sort={filters.sortBy === 'stock' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                  title="Anúncios no ar agora e há quantos dias, em geral, estão anunciados"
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
                    <td>
                      <span className={getPositionClass(item.position)}>
                        {item.position}
                      </span>
                    </td>
                    <td>
                      <div className="table__model-cell">
                        <span className="model-name">{item.normalizedModel}</span>
                        <span className="year-badge">{item.vehicleYear || 'Todos os anos'}</span>
                      </div>
                    </td>
                    <td>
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
                    <td style={{ textAlign: 'right' }}>
                      <span className="price-value">
                        {item.medianPriceActive != null ? formatBRL(item.medianPriceActive) : '—'}
                      </span>
                    </td>
                    <td>
                      <span className="sample-value">
                        {item.soldCount} {item.soldCount === 1 ? 'venda' : 'vendas'} × {item.newCount}{' '}
                        {item.newCount === 1 ? 'entrada' : 'entradas'}
                      </span>
                    </td>
                    <td>
                      <span className="sample-value">
                        {item.activeCount} {item.activeCount === 1 ? 'ativo' : 'ativos'}
                        {item.medianStockAgeDays != null && ` · ${Math.round(item.medianStockAgeDays)}d`}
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

