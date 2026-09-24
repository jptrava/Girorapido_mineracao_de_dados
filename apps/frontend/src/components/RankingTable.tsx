import { useRef, useEffect } from 'react';
import type { RankingItem, PeriodType } from '../types';
import { PERIOD_LABELS } from '../types';
import Pagination from './Pagination';
import {
  type QuadrantFilter,
  QUADRANTS,
  getPrice,
  formatBRL,
  resolveQuadrant,
} from '../utils/matrixUtils';

interface RankingTableProps {
  items: RankingItem[];
  onSelectModel: (model: string) => void;
  hoveredModel?: string | null;
  onHoverModel?: (model: string | null) => void;
  activeFilter?: QuadrantFilter;
  onClearFilter?: () => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  totalElements?: number;
  currentPeriod?: PeriodType;
}

function getPositionClass(position: number): string {
  if (position === 1) return 'position-badge position-badge--1';
  if (position === 2) return 'position-badge position-badge--2';
  if (position === 3) return 'position-badge position-badge--3';
  return 'position-badge position-badge--default';
}

function getGiroStatus(days: number | null | undefined): { label: string; className: string } {
  if (days == null) return { label: '—', className: 'giro-badge--normal' };
  if (days <= 15) return { label: 'Alta Saída', className: 'giro-badge--fast' };
  if (days <= 30) return { label: 'Giro Normal', className: 'giro-badge--normal' };
  return { label: 'Giro Lento', className: 'giro-badge--slow' };
}

export default function RankingTable({
  items,
  onSelectModel,
  hoveredModel,
  onHoverModel,
  activeFilter = 'all',
  onClearFilter,
  searchQuery = '',
  onSearchChange,
  page,
  totalPages,
  onPageChange,
  totalElements,
  currentPeriod,
}: RankingTableProps) {
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll preciso para a linha sem cortar no cabeçalho sticky ou na borda inferior
  useEffect(() => {
    if (!hoveredModel) return;
    const targetRow = rowRefs.current[hoveredModel];
    const container = scrollContainerRef.current;
    if (!targetRow || !container) return;

    const rowRect = targetRow.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();

    const headerOffset = 48; // altura do thead sticky + respiro
    const bottomOffset = 24; // respiro da borda inferior

    if (rowRect.top < containerRect.top + headerOffset) {
      container.scrollBy({
        top: rowRect.top - (containerRect.top + headerOffset),
        behavior: 'smooth',
      });
    } else if (rowRect.bottom > containerRect.bottom - bottomOffset) {
      container.scrollBy({
        top: rowRect.bottom - (containerRect.bottom - bottomOffset),
        behavior: 'smooth',
      });
    }
  }, [hoveredModel]);

  const validDays = items.filter((i) => i.avgDaysOnMarket != null && i.avgDaysOnMarket > 0);
  const avgDays = validDays.length > 0
    ? Math.round(validDays.reduce((acc, i) => acc + i.avgDaysOnMarket, 0) / validDays.length)
    : 25;
  const avgPrice = items.length > 0
    ? Math.round(items.reduce((acc, i) => acc + getPrice(i), 0) / items.length)
    : 95000;

  // Filtragem local por quadrante e por texto de busca
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredItems = items.filter((item) => {
    if (activeFilter !== 'all') {
      const q = resolveQuadrant(item.avgDaysOnMarket, getPrice(item), avgDays, avgPrice);
      if (q !== activeFilter) return false;
    }
    if (normalizedQuery && !item.brandModel.toLowerCase().includes(normalizedQuery)) {
      return false;
    }
    return true;
  });

  return (
    <div className="table-card" id="ranking-section">
      <div className="table-card__header">
        <div className="table-card__title-row">
          <div>
            <h2 className="table-card__title">Lista de Veículos</h2>
            <p className="table-card__subtitle">
              {filteredItems.length} {filteredItems.length === 1 ? 'modelo exibido' : 'modelos exibidos'}
              {currentPeriod && ` · ${PERIOD_LABELS[currentPeriod]}`}
              {totalElements ? ` de ${totalElements} no total` : ''}
            </p>
          </div>

          {activeFilter !== 'all' && onClearFilter && (
            <div className="table-card__filter-pill">
              <span>{QUADRANTS[activeFilter].shortLabel}</span>
              <button
                type="button"
                className="table-card__filter-pill-clear"
                onClick={onClearFilter}
                title="Limpar filtro de quadrante"
                aria-label="Limpar filtro"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {onSearchChange && (
          <div className="table-search-bar">
            <span className="table-search-bar__icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              type="text"
              className="table-search-bar__input"
              placeholder="Buscar modelo ou marca..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-label="Buscar modelo de veículo"
            />
            {searchQuery && (
              <button
                type="button"
                className="table-search-bar__clear"
                onClick={() => onSearchChange('')}
                aria-label="Limpar busca"
              >
                ✕
              </button>
            )}
          </div>
        )}
      </div>

      <div className="table-scroll-container" ref={scrollContainerRef}>
        {filteredItems.length === 0 ? (
          <div className="table-empty-filtered">
            <p className="table-empty-filtered__title">Nenhum veículo encontrado</p>
            <p className="table-empty-filtered__desc">
              Não encontramos resultados para os filtros selecionados nesta página.
            </p>
            {(activeFilter !== 'all' || searchQuery) && (
              <button
                type="button"
                className="table-empty-filtered__reset-btn"
                onClick={() => {
                  onClearFilter?.();
                  onSearchChange?.('');
                }}
              >
                Limpar filtros de busca
              </button>
            )}
          </div>
        ) : (
          <table className="table" id="ranking-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>#</th>
                <th>Modelo</th>
                <th>Tempo de Pátio</th>
                <th>Ofertas</th>
                <th style={{ textAlign: 'right' }}>Preço Médio</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const status = getGiroStatus(item.avgDaysOnMarket);
                const isHovered = hoveredModel === item.brandModel;

                return (
                  <tr
                    key={item.brandModel}
                    ref={(el) => {
                      rowRefs.current[item.brandModel] = el;
                    }}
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
                          {item.avgDaysOnMarket != null ? `${Math.round(item.avgDaysOnMarket)}d` : '—'}
                        </span>
                        {item.avgDaysOnMarket != null && (
                          <span className={`giro-badge ${status.className}`}>
                            {status.label}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className="sample-value">
                        {item.sampleSize != null ? `${item.sampleSize}` : '—'}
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
