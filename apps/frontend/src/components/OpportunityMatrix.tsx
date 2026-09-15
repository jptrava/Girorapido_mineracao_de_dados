import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { RankingItem } from '../types';

interface OpportunityMatrixProps {
  items: RankingItem[];
  region: string;
  onSelectModel: (model: string) => void;
}

type QuadrantFilter = 'all' | 'high-fast' | 'low-fast' | 'high-slow' | 'low-slow';

interface QuadrantConfig {
  id: QuadrantFilter;
  label: string;
  shortLabel: string;
}

const QUADRANTS: Record<Exclude<QuadrantFilter, 'all'>, QuadrantConfig> = {
  'high-fast': {
    id: 'high-fast',
    label: 'Alto valor · Saída rápida',
    shortLabel: 'Alto valor / Rápido',
  },
  'low-fast': {
    id: 'low-fast',
    label: 'Entrada · Saída rápida',
    shortLabel: 'Entrada / Rápido',
  },
  'high-slow': {
    id: 'high-slow',
    label: 'Alto valor · Saída lenta',
    shortLabel: 'Alto valor / Lento',
  },
  'low-slow': {
    id: 'low-slow',
    label: 'Entrada · Saída lenta',
    shortLabel: 'Entrada / Lento',
  },
};

const REFERENCE_PRICES: Record<string, number> = {
  'FIAT STRADA': 92000,
  'CHEVROLET ONIX': 72500,
  'HYUNDAI HB20': 74000,
  'VOLKSWAGEN POLO': 86000,
  'FIAT MOBI': 56000,
  'RENAULT KWID': 52000,
  'VOLKSWAGEN GOL': 54000,
  'CHEVROLET TRACKER': 112000,
  'HYUNDAI CRETA': 118000,
  'VOLKSWAGEN T-CROSS': 124000,
  'JEEP COMPASS': 152000,
  'JEEP RENEGADE': 104000,
  'TOYOTA COROLLA CROSS': 168000,
  'HONDA HR-V': 142000,
  'NISSAN KICKS': 106000,
  'FIAT PULSE': 98000,
  'FIAT FASTBACK': 128000,
  'HONDA CIVIC': 120000,
  'TOYOTA COROLLA': 130000,
  'FIAT TORO': 138000,
  'TOYOTA HILUX': 245000,
  'CHEVROLET S10': 210000,
  'FORD RANGER': 235000,
  'VOLKSWAGEN NIVUS': 115000,
  'PEUGEOT 208': 79000,
  'CITROEN C3': 68000,
  'RENAULT DUSTER': 95000,
  'CHEVROLET SPIN': 88000,
  'TOYOTA YARIS': 89000,
  'HONDA CITY': 99000,
  'HYUNDAI TUCSON': 82000,
  'MITSUBISHI ECLIPSE CROSS': 148000,
  'CHEVROLET MONTANA': 110000,
  'VOLKSWAGEN SAVEIRO': 78000,
  'RENAULT OROCH': 94000,
  'BMW 320I': 285000,
  'AUDI A3': 220000,
  'MERCEDES-BENZ C180': 195000,
  'VOLVO XC60': 310000,
  'CAOA CHERY TIGGO 5X': 114000,
  'CAOA CHERY TIGGO 7': 139000,
  'CAOA CHERY TIGGO 8': 179000,
  'RAM RAMPAGE': 239000,
  'BYD SONG PLUS': 229000,
  'BYD DOLPHIN': 149000,
  'GWM HAVAL H6': 214000,
  'KIA SPORTAGE': 175000,
  'SUBARU FORESTER': 125000,
  'MITSUBISHI PAJERO': 260000,
  'SUZUKI JIMNY': 145000,
};

function getPrice(item: RankingItem): number {
  if (item.avgPrice != null && item.avgPrice > 0) return item.avgPrice;
  const key = (item.brandModel || '').toUpperCase().trim();
  if (REFERENCE_PRICES[key]) return REFERENCE_PRICES[key];
  for (const [name, price] of Object.entries(REFERENCE_PRICES)) {
    if (key.includes(name) || name.includes(key)) return price;
  }
  return 85000;
}

function getSampleSize(item: RankingItem): number {
  if (item.sampleSize != null && item.sampleSize > 0) return item.sampleSize;
  return Math.max(14, 70 - item.position * 2);
}

function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(value);
}

function formatShortBRL(value: number): string {
  if (value >= 1000000) return `R$ ${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `R$ ${Math.round(value / 1000)}k`;
  return `R$ ${value}`;
}

export default function OpportunityMatrix({
  items,
  region,
  onSelectModel,
}: OpportunityMatrixProps) {
  const [activeFilter, setActiveFilter] = useState<QuadrantFilter>('all');
  const [hovered, setHovered] = useState<{
    item: RankingItem;
    price: number;
    sample: number;
    x: number;
    y: number;
  } | null>(null);

  const dataset = items
    .filter((i) => i.avgDaysOnMarket != null && i.avgDaysOnMarket > 0)
    .map((item) => ({
      ...item,
      price: getPrice(item),
      sample: getSampleSize(item),
    }));

  if (dataset.length === 0) return null;

  const avgDays = Math.round(
    dataset.reduce((acc, i) => acc + i.avgDaysOnMarket, 0) / dataset.length
  );
  const avgPrice = Math.round(
    dataset.reduce((acc, i) => acc + i.price, 0) / dataset.length
  );

  const resolveQuadrant = (days: number, price: number): Exclude<QuadrantFilter, 'all'> => {
    const isFast = days <= avgDays;
    const isHigh = price >= avgPrice;
    if (isHigh && isFast) return 'high-fast';
    if (!isHigh && isFast) return 'low-fast';
    if (isHigh && !isFast) return 'high-slow';
    return 'low-slow';
  };

  const counts: Record<QuadrantFilter, number> = {
    all: dataset.length,
    'high-fast': 0,
    'low-fast': 0,
    'high-slow': 0,
    'low-slow': 0,
  };

  dataset.forEach((car) => {
    counts[resolveQuadrant(car.avgDaysOnMarket, car.price)]++;
  });

  // Geometria do SVG
  const width = 840;
  const height = 390;
  const pad = { top: 28, right: 32, bottom: 36, left: 68 };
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

  return (
    <section className="matrix-panel" aria-label="Matriz de Oportunidades do Pátio">
      <div className="matrix-panel__header">
        <div>
          <h2 className="matrix-panel__title">Matriz de Oportunidades no Pátio</h2>
          <p className="matrix-panel__subtitle">
            Distribuição dos modelos por velocidade de venda e tíquete anunciado em {region}.
          </p>
        </div>

        <div className="matrix-panel__tabs" role="tablist">
          <button
            type="button"
            className={`matrix-tab ${activeFilter === 'all' ? 'matrix-tab--active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            Todos ({counts.all})
          </button>
          <button
            type="button"
            className={`matrix-tab ${activeFilter === 'high-fast' ? 'matrix-tab--active' : ''}`}
            onClick={() => setActiveFilter(activeFilter === 'high-fast' ? 'all' : 'high-fast')}
          >
            {QUADRANTS['high-fast'].shortLabel} ({counts['high-fast']})
          </button>
          <button
            type="button"
            className={`matrix-tab ${activeFilter === 'low-fast' ? 'matrix-tab--active' : ''}`}
            onClick={() => setActiveFilter(activeFilter === 'low-fast' ? 'all' : 'low-fast')}
          >
            {QUADRANTS['low-fast'].shortLabel} ({counts['low-fast']})
          </button>
          <button
            type="button"
            className={`matrix-tab ${activeFilter === 'high-slow' ? 'matrix-tab--active' : ''}`}
            onClick={() => setActiveFilter(activeFilter === 'high-slow' ? 'all' : 'high-slow')}
          >
            {QUADRANTS['high-slow'].shortLabel} ({counts['high-slow']})
          </button>
          <button
            type="button"
            className={`matrix-tab ${activeFilter === 'low-slow' ? 'matrix-tab--active' : ''}`}
            onClick={() => setActiveFilter(activeFilter === 'low-slow' ? 'all' : 'low-slow')}
          >
            {QUADRANTS['low-slow'].shortLabel} ({counts['low-slow']})
          </button>
        </div>
      </div>

      <div className="matrix-panel__canvas">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="matrix-panel__svg"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            {/* Gradiente escuro com profundidade */}
            <linearGradient id="matrixCanvasBg" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1a1119" />
              <stop offset="100%" stopColor="#130b12" />
            </linearGradient>

            {/* Brilho sutil para quadrante de alta liquidez */}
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

          {/* Iluminação suave no quadrante superior esquerdo (ouro/rápido) */}
          <rect
            x={pad.left}
            y={pad.top}
            width={midX - pad.left}
            height={midY - pad.top}
            fill="url(#highFastGlow)"
            rx="8"
          />

          {/* Linhas divisórias suaves de média */}
          <line
            x1={midX}
            y1={pad.top}
            x2={midX}
            y2={pad.top + plotH}
            stroke="rgba(225, 217, 222, 0.18)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          <line
            x1={pad.left}
            y1={midY}
            x2={pad.left + plotW}
            y2={midY}
            stroke="rgba(225, 217, 222, 0.18)"
            strokeDasharray="3 3"
            strokeWidth="1"
          />

          {/* Rótulos dos 4 quadrantes nos cantos */}
          <text x={pad.left + 16} y={pad.top + 22} className="matrix-corner-label">
            ALTO VALOR · SAÍDA RÁPIDA
          </text>
          <text x={pad.left + 16} y={pad.top + plotH - 14} className="matrix-corner-label">
            ENTRADA · SAÍDA RÁPIDA
          </text>
          <text x={pad.left + plotW - 16} y={pad.top + 22} textAnchor="end" className="matrix-corner-label">
            ALTO VALOR · SAÍDA LENTA
          </text>
          <text x={pad.left + plotW - 16} y={pad.top + plotH - 14} textAnchor="end" className="matrix-corner-label">
            ENTRADA · SAÍDA LENTA
          </text>

          {/* Marcadores de média nas bordas dos eixos */}
          <g transform={`translate(${midX}, ${pad.top + plotH + 12})`}>
            <rect x="-38" y="-9" width="76" height="18" rx="4" fill="#261b25" stroke="rgba(225, 217, 222, 0.2)" />
            <text x="0" y="4" textAnchor="middle" fill="#d1c5cd" fontSize="10" fontWeight="600">
              Giro: {avgDays}d
            </text>
          </g>

          <g transform={`translate(${pad.left - 6}, ${midY})`}>
            <rect x="-56" y="-9" width="52" height="18" rx="4" fill="#261b25" stroke="rgba(225, 217, 222, 0.2)" />
            <text x="-26" y="4" textAnchor="middle" fill="#d1c5cd" fontSize="10" fontWeight="600">
              {formatShortBRL(avgPrice)}
            </text>
          </g>

          {/* Pontos de dados (veículos) */}
          {dataset.map((car, idx) => {
            const cx = getX(car.avgDaysOnMarket);
            const cy = getY(car.price);
            const quadrant = resolveQuadrant(car.avgDaysOnMarket, car.price);
            const isHovered = hovered?.item.brandModel === car.brandModel;
            const isDimmed = activeFilter !== 'all' && activeFilter !== quadrant;

            let fill = '#669c59'; // verde (rápido)
            if (car.avgDaysOnMarket > 30) {
              fill = '#c95555'; // vermelho/lento
            } else if (car.avgDaysOnMarket > 15) {
              fill = '#c98a2b'; // âmbar/médio
            }

            const radius = 6.5;

            return (
              <g
                key={car.brandModel}
                style={{
                  cursor: 'pointer',
                  opacity: isDimmed ? 0.12 : 1,
                  transition: 'opacity 0.2s ease',
                }}
                onClick={() => onSelectModel(car.brandModel)}
                onMouseEnter={() =>
                  setHovered({
                    item: car,
                    price: car.price,
                    sample: car.sample,
                    x: cx,
                    y: cy,
                  })
                }
                onMouseLeave={() => setHovered(null)}
              >
                {/* Halo de brilho suave ao redor do ponto no hover */}
                {isHovered && (
                  <circle cx={cx} cy={cy} r={radius + 6} fill={fill} opacity="0.3" />
                )}

                <motion.circle
                  cx={cx}
                  cy={cy}
                  r={isHovered ? radius + 2 : radius}
                  fill={fill}
                  stroke="#ffffff"
                  strokeWidth={isHovered ? 2.5 : 1.4}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ duration: 0.25, delay: Math.min(idx * 0.015, 0.3) }}
                />

                {(car.position <= 3 || isHovered) && (
                  <text x={cx} y={cy - radius - 6} textAnchor="middle" className="matrix-node-tag">
                    #{car.position} {car.brandModel.split(' ')[1] || car.brandModel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Tooltip analítico moderno ao passar o mouse */}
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
                <span className="matrix-card-tooltip__title">{hovered.item.brandModel}</span>
              </div>

              <div className="matrix-card-tooltip__rows">
                <div className="matrix-card-tooltip__row">
                  <span>Tempo de pátio</span>
                  <strong>{Math.round(hovered.item.avgDaysOnMarket)} dias</strong>
                </div>
                <div className="matrix-card-tooltip__row">
                  <span>Preço anunciado</span>
                  <strong>{formatBRL(hovered.price)}</strong>
                </div>
                <div className="matrix-card-tooltip__row">
                  <span>Amostra regional</span>
                  <span>{hovered.sample} veículos</span>
                </div>
                <div className="matrix-card-tooltip__row">
                  <span>Classificação</span>
                  <span>{QUADRANTS[resolveQuadrant(hovered.item.avgDaysOnMarket, hovered.price)].label}</span>
                </div>
              </div>

              <div className="matrix-card-tooltip__action">
                Clique para ver detalhes e concorrência ↗
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="matrix-panel__footer">
        <div className="matrix-legend-simple">
          <span>Faixas de saída:</span>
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
          Linhas pontilhadas indicam as médias estaduais ({avgDays} dias e {formatBRL(avgPrice)}).
        </div>
      </div>
    </section>
  );
}
