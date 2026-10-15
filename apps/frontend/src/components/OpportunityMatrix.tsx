import { useState, useRef, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { MatrixPoint, RankingRowKey } from '../types';
import {
  type QuadrantFilter,
  QUADRANTS,
  formatBRL,
  formatShortBRL,
  resolveQuadrant,
  rowKey,
  rowLabel,
} from '../utils/matrixUtils';

interface OpportunityMatrixProps {
  /** Top 50 por score, já sem linhas sem venda ou sem preço (GET /ranking/overview). */
  points: MatrixPoint[];
  region: string;
  onSelectRow: (row: RankingRowKey) => void;
  activeFilter?: QuadrantFilter;
  onFilterChange?: (filter: QuadrantFilter) => void;
  /** rowKey() da linha destacada (sincronizado com a tabela). */
  hoveredKey?: string | null;
  onHoverKey?: (key: string | null) => void;
  searchQuery?: string;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

export default function OpportunityMatrix({
  points,
  region,
  onSelectRow,
  activeFilter: controlledFilter,
  onFilterChange,
  hoveredKey,
  onHoverKey,
  searchQuery = '',
  isExpanded = false,
  onToggleExpand,
}: OpportunityMatrixProps) {
  const [internalFilter, setInternalFilter] = useState<QuadrantFilter>('all');
  const activeFilter = controlledFilter !== undefined ? controlledFilter : internalFilter;

  const handleFilterClick = (filter: QuadrantFilter) => {
    const next = activeFilter === filter ? 'all' : filter;
    if (onFilterChange) {
      onFilterChange(next);
    } else {
      setInternalFilter(next);
    }
  };

  const containerRef = useRef<HTMLElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const handleFullscreenChange = () => {
      const activeEl = document.fullscreenElement || (document as any).webkitFullscreenElement;
      setIsFullscreen(activeEl === containerRef.current);
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const el = containerRef.current as (HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      }) | null;
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void>;
        webkitFullscreenElement?: Element | null;
      };

      if (!document.fullscreenElement && !doc.webkitFullscreenElement) {
        if (el?.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el?.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      } else {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      }
    } catch (err) {
      console.error('Erro ao alternar tela cheia:', err);
    }
  }, []);

  const renderActionButtons = () => (
    <div className="card-action-group">
      <button
        type="button"
        className={`card-action-btn ${isFullscreen ? 'card-action-btn--active' : ''}`}
        onClick={toggleFullscreen}
        title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
        aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
      >
        {isFullscreen ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
          </svg>
        ) : (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
          </svg>
        )}
      </button>

      {onToggleExpand && (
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
      )}
    </div>
  );

  // Pontos já vêm ordenados por score: a posição é a ordem na lista.
  const dataset = points.map((point, idx) => ({
    ...point,
    key: rowKey(point),
    label: rowLabel(point),
    position: idx + 1,
    avgDaysOnMarket: point.medianDaysOnLot,
    price: point.medianPriceActive,
    sample: point.soldCount,
  }));

  const [hovered, setHovered] = useState<{
    item: (typeof dataset)[number];
    price: number;
    sample: number;
    x: number;
    y: number;
  } | null>(null);

  if (dataset.length === 0) {
    return (
      <section
        ref={containerRef}
        className={`matrix-panel ${isExpanded ? 'matrix-panel--expanded' : ''} ${isFullscreen ? 'matrix-panel--fullscreen' : ''}`}
        aria-label="Matriz de Oportunidades do Pátio"
      >
        <div className="matrix-panel__header">
          <div>
            <h2 className="matrix-panel__title">Matriz de Oportunidades</h2>
            <p className="matrix-panel__subtitle">
              Velocidade de venda versus tíquete médio em {region}
            </p>
          </div>
          <div className="matrix-panel__header-right">
            {renderActionButtons()}
          </div>
        </div>
        <div className="table-empty-filtered" style={{ margin: 'auto' }}>
          <p className="table-empty-filtered__title">Nenhum dado para o gráfico</p>
          <p className="table-empty-filtered__desc">
            Ajuste os filtros de giro, preço ou ofertas para visualizar as oportunidades de mercado.
          </p>
        </div>
      </section>
    );
  }

  const avgDays = Math.round(
    dataset.reduce((acc, i) => acc + i.avgDaysOnMarket, 0) / dataset.length
  );
  const avgPrice = Math.round(
    dataset.reduce((acc, i) => acc + i.price, 0) / dataset.length
  );

  const counts: Record<QuadrantFilter, number> = {
    all: dataset.length,
    'high-fast': 0,
    'low-fast': 0,
    'high-slow': 0,
    'low-slow': 0,
  };

  dataset.forEach((car) => {
    counts[resolveQuadrant(car.avgDaysOnMarket, car.price, avgDays, avgPrice)]++;
  });

  const width = 760;
  const height = 460;
  const pad = { top: 22, right: 26, bottom: 34, left: 66 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minDays = Math.max(0, Math.floor(Math.min(...dataset.map((i) => i.avgDaysOnMarket)) * 0.85));
  const maxDays = Math.ceil(Math.max(...dataset.map((i) => i.avgDaysOnMarket)) * 1.1);
  const minPrice = Math.max(0, Math.floor(Math.min(...dataset.map((i) => i.price)) * 0.85));
  const maxPrice = Math.ceil(Math.max(...dataset.map((i) => i.price)) * 1.1);

  const getX = (days: number) => pad.left + ((days - minDays) / (maxDays - minDays || 1)) * plotW;
  const getY = (price: number) => pad.top + (1 - (price - minPrice) / (maxPrice - minPrice || 1)) * plotH;

  const midX = getX(avgDays);
  const midY = getY(avgPrice);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  return (
    <section
      ref={containerRef}
      className={`matrix-panel ${isExpanded ? 'matrix-panel--expanded' : ''} ${isFullscreen ? 'matrix-panel--fullscreen' : ''}`}
      aria-label="Matriz de Oportunidades do Pátio"
    >
      <div className="matrix-panel__header">
        <div>
          <h2 className="matrix-panel__title">Matriz de Oportunidades</h2>
          <p className="matrix-panel__subtitle">
            Velocidade de venda versus tíquete médio em {region}
          </p>
        </div>

        <div className="matrix-panel__header-right">
          <div className="matrix-panel__tabs" role="tablist">
            <button
              type="button"
              className={`matrix-tab ${activeFilter === 'all' ? 'matrix-tab--active' : ''}`}
              onClick={() => handleFilterClick('all')}
            >
              Todos ({counts.all})
            </button>
            <button
              type="button"
              className={`matrix-tab ${activeFilter === 'high-fast' ? 'matrix-tab--active' : ''}`}
              onClick={() => handleFilterClick('high-fast')}
            >
              {QUADRANTS['high-fast'].shortLabel} ({counts['high-fast']})
            </button>
            <button
              type="button"
              className={`matrix-tab ${activeFilter === 'low-fast' ? 'matrix-tab--active' : ''}`}
              onClick={() => handleFilterClick('low-fast')}
            >
              {QUADRANTS['low-fast'].shortLabel} ({counts['low-fast']})
            </button>
            <button
              type="button"
              className={`matrix-tab ${activeFilter === 'high-slow' ? 'matrix-tab--active' : ''}`}
              onClick={() => handleFilterClick('high-slow')}
            >
              {QUADRANTS['high-slow'].shortLabel} ({counts['high-slow']})
            </button>
            <button
              type="button"
              className={`matrix-tab ${activeFilter === 'low-slow' ? 'matrix-tab--active' : ''}`}
              onClick={() => handleFilterClick('low-slow')}
            >
              {QUADRANTS['low-slow'].shortLabel} ({counts['low-slow']})
            </button>
          </div>

          {renderActionButtons()}
        </div>
      </div>

      <div className="matrix-panel__canvas">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="matrix-panel__svg"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <linearGradient id="matrixCanvasBg" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1a1119" />
              <stop offset="100%" stopColor="#130b12" />
            </linearGradient>

            <radialGradient id="highFastGlow" cx="20%" cy="20%" r="60%">
              <stop offset="0%" stopColor="rgba(102, 156, 89, 0.08)" />
              <stop offset="100%" stopColor="transparent" />
            </radialGradient>
          </defs>

          {/* Fundo do painel gráfico */}
          <rect
            x={pad.left}
            y={pad.top}
            width={plotW}
            height={plotH}
            fill="url(#matrixCanvasBg)"
            stroke="rgba(225, 217, 222, 0.1)"
            strokeWidth="1"
            rx="8"
          />

          {/* Iluminação suave no quadrante superior esquerdo (alta liquidez) */}
          <rect
            x={pad.left}
            y={pad.top}
            width={midX - pad.left}
            height={midY - pad.top}
            fill="url(#highFastGlow)"
            rx="8"
          />

          {/* Linhas divisórias suaves de média */}
          <motion.line
            initial={false}
            animate={{ x1: midX, x2: midX }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            y1={pad.top}
            y2={pad.top + plotH}
            stroke="rgba(225, 217, 222, 0.18)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <motion.line
            initial={false}
            animate={{ y1: midY, y2: midY }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            x1={pad.left}
            x2={pad.left + plotW}
            stroke="rgba(225, 217, 222, 0.18)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {/* Rótulos dos 4 quadrantes */}
          <text x={pad.left + 16} y={pad.top + 22} className="matrix-corner-label">
            ALTO VALOR · SAÍDA RÁPIDA
          </text>
          <text x={pad.left + 16} y={pad.top + plotH - 14} className="matrix-corner-label">
            BARATO · SAÍDA RÁPIDA
          </text>
          <text x={pad.left + plotW - 16} y={pad.top + 22} textAnchor="end" className="matrix-corner-label">
            ALTO VALOR · SAÍDA LENTA
          </text>
          <text x={pad.left + plotW - 16} y={pad.top + plotH - 14} textAnchor="end" className="matrix-corner-label">
            BARATO · SAÍDA LENTA
          </text>

          {/* Marcadores de média nos eixos */}
          <motion.g
            initial={false}
            animate={{ transform: `translate(${midX}px, ${pad.top + plotH + 12}px)` }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          >
            <rect x="-38" y="-9" width="76" height="18" rx="4" fill="#261b25" stroke="rgba(225, 217, 222, 0.2)" />
            <text x="0" y="4" textAnchor="middle" fill="#d1c5cd" fontSize="10" fontWeight="600">
              Giro: {avgDays}d
            </text>
          </motion.g>

          <motion.g
            initial={false}
            animate={{ transform: `translate(${pad.left - 6}px, ${midY}px)` }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          >
            <rect x="-56" y="-9" width="52" height="18" rx="4" fill="#261b25" stroke="rgba(225, 217, 222, 0.2)" />
            <text x="-26" y="4" textAnchor="middle" fill="#d1c5cd" fontSize="10" fontWeight="600">
              {formatShortBRL(avgPrice)}
            </text>
          </motion.g>

          {/* Pontos de dados */}
          {dataset.map((car) => {
            const cx = getX(car.avgDaysOnMarket);
            const cy = getY(car.price);
            const quadrant = resolveQuadrant(car.avgDaysOnMarket, car.price, avgDays, avgPrice);
            const isHoveredLocal = hovered?.item.key === car.key;
            const isHoveredExternal = hoveredKey === car.key;
            const isHovered = isHoveredLocal || isHoveredExternal;
            const matchesQuadrant = activeFilter === 'all' || activeFilter === quadrant;
            const matchesSearch = !normalizedQuery || car.label.toLowerCase().includes(normalizedQuery);
            const isDimmed = !matchesQuadrant || !matchesSearch;

            let fill = '#669c59'; // verde (rápido)
            if (car.avgDaysOnMarket > 30) {
              fill = '#c95555'; // vermelho (lento)
            } else if (car.avgDaysOnMarket > 15) {
              fill = '#c98a2b'; // âmbar (médio)
            }

            const radius = 6.5;

            return (
              <g
                key={car.key}
                style={{
                  cursor: 'pointer',
                  opacity: isDimmed ? 0.14 : 1,
                  transition: 'opacity 0.2s ease',
                }}
                onClick={() => onSelectRow(car)}
                onMouseEnter={() => {
                  setHovered({
                    item: car,
                    price: car.price,
                    sample: car.sample,
                    x: cx,
                    y: cy,
                  });
                  onHoverKey?.(car.key);
                }}
                onMouseLeave={() => {
                  setHovered(null);
                  onHoverKey?.(null);
                }}
              >
                {/* Halo de destaque no hover */}
                {isHovered && (
                  <circle cx={cx} cy={cy} r={radius + 8} fill={fill} opacity="0.4" />
                )}

                <motion.circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? radius + 2.5 : radius}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth={isHovered ? 2.5 : 1.4}
                  initial={false}
                  animate={{ cx, cy, fill }}
                  transition={{
                    cx: { duration: 0.38, ease: [0.16, 1, 0.3, 1] },
                    cy: { duration: 0.38, ease: [0.16, 1, 0.3, 1] },
                    fill: { duration: 0.25 },
                  }}
                />

                {(car.position <= 3 || isHovered) && (
                  <motion.text
                    initial={false}
                    animate={{ x: cx, y: cy - radius - 6 }}
                    transition={{
                      x: { duration: 0.38, ease: [0.16, 1, 0.3, 1] },
                      y: { duration: 0.38, ease: [0.16, 1, 0.3, 1] },
                    }}
                    textAnchor="middle"
                    className="matrix-node-tag"
                  >
                    #{car.position} {car.label.split(' ').slice(1).join(' ') || car.label}
                  </motion.text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Tooltip analítico */}
        <AnimatePresence>
          {hovered && (
            <motion.div
              className="matrix-card-tooltip"
              style={{
                left: `${(hovered.x / width) * 100}%`,
                top: `${(hovered.y / height) * 100}%`,
              }}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 2 }}
              transition={{ duration: 0.12 }}
            >
              <div className="matrix-card-tooltip__header">
                <span className="matrix-card-tooltip__rank">#{hovered.item.position}</span>
                <span className="matrix-card-tooltip__title">{hovered.item.label}</span>
              </div>

              <div className="matrix-card-tooltip__rows">
                <div className="matrix-card-tooltip__row">
                  <span>Giro (mediana)</span>
                  <strong>{Math.round(hovered.item.avgDaysOnMarket)} dias</strong>
                </div>
                <div className="matrix-card-tooltip__row">
                  <span>Preço mediano</span>
                  <strong>{formatBRL(hovered.price)}</strong>
                </div>
                <div className="matrix-card-tooltip__row">
                  <span>Vendas na janela</span>
                  <span>{hovered.sample} {hovered.sample === 1 ? 'venda' : 'vendas'}</span>
                </div>
                <div className="matrix-card-tooltip__row">
                  <span>Classificação</span>
                  <span>
                    {QUADRANTS[resolveQuadrant(hovered.item.avgDaysOnMarket, hovered.price, avgDays, avgPrice)].label}
                  </span>
                </div>
              </div>

              <div className="matrix-card-tooltip__action">
                Clique para ver concorrência ↗
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="matrix-panel__footer">
        <div className="matrix-legend-simple">
          <span>Faixas:</span>
          <span className="matrix-legend-item">
            <span className="matrix-swatch matrix-swatch--fast" />
            Até 15 dias (rápida)
          </span>
          <span className="matrix-legend-item">
            <span className="matrix-swatch matrix-swatch--normal" />
            16 a 30 dias (média)
          </span>
          <span className="matrix-legend-item">
            <span className="matrix-swatch matrix-swatch--slow" />
            Acima de 30 dias (lenta)
          </span>
        </div>

        <div className="matrix-panel__caption">
          Médias: {avgDays} dias · {formatBRL(avgPrice)}
        </div>
      </div>
    </section>
  );
}
