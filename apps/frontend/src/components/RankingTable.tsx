import { useRef, useEffect } from 'react';
import type { RankingItem, PeriodType, RankingFilters, SortColumn, SortDirection } from '../types';
import {
  PERIOD_LABELS,
  DEFAULT_RANKING_FILTERS,
} from '../types';
import Pagination from './Pagination';
import FilterToolbar from './FilterToolbar';
import {
  type QuadrantFilter,
  getPrice,
  formatBRL,
} from '../utils/matrixUtils';

interface RankingTableProps {
  items: RankingItem[];
  onSelectModel: (model: string) => void;
  hoveredModel?: string | null;
  onHoverModel?: (model: string | null) => void;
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
  onSelectModel,
  hoveredModel,
  onHoverModel,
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
}: RankingTableProps) {
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll preciso para a linha sem cortar no cabeçalho sticky ou na borda inferior
  useEffect(() => {
    if (!hoveredModel) return;
    const targetRow = rowRefs.current[hoveredModel];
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
  }, [hoveredModel]);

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
    <div className="table-card" id="ranking-section">
      <div className="table-card__header">
        {/* Título */}
        <div className="table-card__title-row">
          <div>
            <h2 className="table-card__title">Lista de Veículos</h2>
            <p className="table-card__subtitle">
              {items.length} {items.length === 1 ? 'modelo exibido' : 'modelos exibidos'}
              {currentPeriod && ` · ${PERIOD_LABELS[currentPeriod]}`}
              {totalElements ? ` de ${totalElements} no total` : ''}
            </p>
          </div>
        </div>

        {/* Toolbar de Filtros moderna e compacta */}
        <FilterToolbar
          filters={filters}
          onFiltersChange={onFiltersChange}
          onPageChange={onPageChange}
          activeQuadrant={activeFilter}
          onClearQuadrant={onClearFilter}
          brands={brands}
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
                >
                  Tempo de Pátio <SortIcon col="days" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  onClick={() => handleSort('sales')}
                  aria-sort={filters.sortBy === 'sales' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                  title="Unidades vendidas na janela selecionada"
                >
                  Vendas <SortIcon col="sales" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
                <th
                  className="th-sortable"
                  style={{ textAlign: 'right' }}
                  onClick={() => handleSort('price')}
                  aria-sort={filters.sortBy === 'price' ? (filters.sortDirection === 'ASC' ? 'ascending' : 'descending') : 'none'}
                >
                  Preço Médio <SortIcon col="price" sortBy={filters.sortBy} sortDirection={filters.sortDirection} />
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const status = getGiroStatus(item.avgDaysOnMarket);
                const isHovered = hoveredModel === item.brandModel;

                return (
                  <tr
                    key={item.brandModel}
                    ref={(el) => { rowRefs.current[item.brandModel] = el; }}
                    className={isHovered ? 'table-row--highlighted' : ''}
                    onClick={() => onSelectModel(item.brandModel)}
                    onMouseEnter={() => onHoverModel?.(item.brandModel)}
                    onMouseLeave={() => onHoverModel?.(null)}
                    title={`Ver detalhes e concorrência de ${item.brandModel}`}
                  >
                    <td>
                      <span className={getPositionClass(item.position)}>
                        {item.position}
                      </span>
                    </td>
                    <td>
                      <div className="table__model-cell">
                        <span className="model-name">{item.brandModel}</span>
                      </div>
                    </td>
                    <td>
                      <div className="table__giro-cell">
                        <span className="giro-days">
                          {item.avgDaysOnMarket != null ? `${Math.round(item.avgDaysOnMarket)} dias` : '—'}
                        </span>
                        <span className={`giro-badge ${status.className}`}>
                          {status.label}
                        </span>
                      </div>
                    </td>
                    <td>
                      <span className="sample-value">
                        {item.salesVolume} {item.salesVolume === 1 ? 'venda' : 'vendas'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="price-value">{formatBRL(getPrice(item))}</span>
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

