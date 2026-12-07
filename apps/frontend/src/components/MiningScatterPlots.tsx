import { useState } from 'react';
import type {
  ClusterScatterPoint,
  ElbowPoint,
  KMeansClusterSummary,
  ScatterBgPoint,
  SimilarVehicleNeighbor,
} from '../types';

function formatBRL(v: number): string {
  return v.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

function formatShortBRL(v: number): string {
  if (v >= 1000) return `R$ ${Math.round(v / 1000)}k`;
  return `R$ ${Math.round(v)}`;
}

/* ── 1. Gráfico de Dispersão KNN (Preço × Quilometragem) ──────────────── */

interface KnnChartProps {
  target: {
    normalizedModel: string;
    vehicleYear: number;
    price: number;
    mileage: number;
  };
  neighbors: SimilarVehicleNeighbor[];
  background: ScatterBgPoint[];
  highlightedId?: string | null;
  onHighlight?: (id: string | null) => void;
}

export function KnnSimilarityChart({
  target,
  neighbors,
  background,
  highlightedId,
  onHighlight,
}: KnnChartProps) {
  const [hoverInfo, setHoverInfo] = useState<{
    title: string;
    sub: string;
    x: number;
    y: number;
  } | null>(null);

  const width = 620;
  const height = 340;
  const pad = { top: 24, right: 24, bottom: 44, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allPrices = [target.price, ...neighbors.map((n) => n.price), ...background.map((b) => b.price)];
  const allKms = [target.mileage, ...neighbors.map((n) => n.mileage), ...background.map((b) => b.mileage)];

  const minP = Math.min(...allPrices) * 0.92;
  const maxP = Math.max(...allPrices) * 1.05;
  const minKm = Math.max(0, Math.min(...allKms) * 0.85);
  const maxKm = Math.max(...allKms) * 1.06;

  const scaleX = (km: number) =>
    pad.left + ((km - minKm) / Math.max(1, maxKm - minKm)) * plotW;
  const scaleY = (price: number) =>
    pad.top + plotH - ((price - minP) / Math.max(1, maxP - minP)) * plotH;

  const tx = scaleX(target.mileage);
  const ty = scaleY(target.price);

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minKm + t * (maxKm - minKm));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minP + t * (maxP - minP));

  return (
    <div className="mining-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="mining-svg" role="img" aria-label="Dispersão KNN Preço por Quilometragem">
        <rect x={pad.left} y={pad.top} width={plotW} height={plotH} rx="8" fill="#160e15" stroke="rgba(225,217,222,0.12)" />

        {yTicks.map((val, i) => {
          const y = scaleY(val);
          return (
            <g key={`y-${i}`}>
              <line x1={pad.left} x2={pad.left + plotW} y1={y} y2={y} stroke="rgba(225,217,222,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="#a798a4" fontSize="10">
                {formatShortBRL(val)}
              </text>
            </g>
          );
        })}

        {xTicks.map((val, i) => {
          const x = scaleX(val);
          return (
            <g key={`x-${i}`}>
              <line x1={x} x2={x} y1={pad.top} y2={pad.top + plotH} stroke="rgba(225,217,222,0.06)" />
              <text x={x} y={pad.top + plotH + 16} textAnchor="middle" fill="#a798a4" fontSize="10">
                {Math.round(val / 1000)}k km
              </text>
            </g>
          );
        })}

        <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" fill="#b7a7b3" fontSize="11">
          Quilometragem (km)
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fill="#b7a7b3"
          fontSize="11"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
        >
          Preço (R$)
        </text>

        {/* Pontos de contexto do mercado */}
        {background.map((b) => (
          <circle
            key={b.id}
            cx={scaleX(b.mileage)}
            cy={scaleY(b.price)}
            r={3.2}
            fill="rgba(225, 217, 222, 0.16)"
          />
        ))}

        {/* Arestas ligando o carro-alvo aos K vizinhos mais próximos */}
        {neighbors.map((n) => {
          const nx = scaleX(n.mileage);
          const ny = scaleY(n.price);
          const isHot = highlightedId === n.id;
          return (
            <line
              key={`edge-${n.id}`}
              x1={tx}
              y1={ty}
              x2={nx}
              y2={ny}
              stroke={isHot ? '#f6ad55' : 'rgba(102, 156, 89, 0.5)'}
              strokeWidth={isHot ? 2 : 1.2}
              strokeDasharray="4 3"
            />
          );
        })}

        {/* K vizinhos mais próximos */}
        {neighbors.map((n) => {
          const nx = scaleX(n.mileage);
          const ny = scaleY(n.price);
          const isHot = highlightedId === n.id;
          return (
            <g
              key={n.id}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => {
                onHighlight?.(n.id);
                setHoverInfo({
                  title: `#${n.rank} ${n.normalizedModel} ${n.vehicleYear}`,
                  sub: `${formatBRL(n.price)} · ${(n.mileage / 1000).toFixed(0)} mil km · ${n.similarityPercent}% similar`,
                  x: nx,
                  y: ny,
                });
              }}
              onMouseLeave={() => {
                onHighlight?.(null);
                setHoverInfo(null);
              }}
            >
              <circle
                cx={nx}
                cy={ny}
                r={isHot ? 8 : 6}
                fill={isHot ? '#f6ad55' : '#669C59'}
                stroke="#120b12"
                strokeWidth="1.5"
              />
              <text x={nx} y={ny + 3} textAnchor="middle" fill="#120b12" fontSize="8" fontWeight="700">
                {n.rank}
              </text>
            </g>
          );
        })}

        {/* Carro escolhido (alvo) */}
        <g
          onMouseEnter={() =>
            setHoverInfo({
              title: `Alvo: ${target.normalizedModel} ${target.vehicleYear}`,
              sub: `${formatBRL(target.price)} · ${(target.mileage / 1000).toFixed(0)} mil km`,
              x: tx,
              y: ty,
            })
          }
          onMouseLeave={() => setHoverInfo(null)}
        >
          <circle cx={tx} cy={ty} r={14} fill="rgba(246, 173, 85, 0.22)" />
          <polygon
            points={`${tx},${ty - 9} ${tx + 9},${ty} ${tx},${ty + 9} ${tx - 9},${ty}`}
            fill="#f6ad55"
            stroke="#120b12"
            strokeWidth="1.8"
          />
        </g>

        {hoverInfo && (
          <g transform={`translate(${Math.min(Math.max(hoverInfo.x - 95, pad.left), width - 215)}, ${Math.max(hoverInfo.y - 52, 8)})`}>
            <rect width="205" height="40" rx="6" fill="#261b25" stroke="rgba(246, 173, 85, 0.55)" />
            <text x="10" y="16" fill="#ffffff" fontSize="11" fontWeight="600">
              {hoverInfo.title}
            </text>
            <text x="10" y="31" fill="#d1c5cd" fontSize="10">
              {hoverInfo.sub}
            </text>
          </g>
        )}
      </svg>

      <div className="mining-legend">
        <span><i className="mining-dot mining-dot--target" /> Veículo escolhido (Alvo)</span>
        <span><i className="mining-dot mining-dot--neighbor" /> K vizinhos mais próximos</span>
        <span><i className="mining-dot mining-dot--bg" /> Amostra do mercado</span>
      </div>
    </div>
  );
}

/* ── 2. Gráfico de Clusters K-Means ──────────────────────────────────────── */

interface KMeansChartProps {
  points: ClusterScatterPoint[];
  clusters: KMeansClusterSummary[];
  xAxis: 'daysOnLot' | 'mileage';
  activeClusterId: number | null;
}

export function KMeansClusterChart({
  points,
  clusters,
  xAxis,
  activeClusterId,
}: KMeansChartProps) {
  const [hovered, setHovered] = useState<{ label: string; sub: string; x: number; y: number } | null>(null);

  const width = 620;
  const height = 340;
  const pad = { top: 24, right: 24, bottom: 44, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const colorMap = new Map(clusters.map((c) => [c.id, c.color]));

  const xVals = [
    ...points.map((p) => (xAxis === 'daysOnLot' ? p.daysOnLot : p.mileage)),
    ...clusters.map((c) => (xAxis === 'daysOnLot' ? c.centroid.avgDaysOnLot : c.centroid.avgMileage)),
  ];
  const yVals = [...points.map((p) => p.price), ...clusters.map((c) => c.centroid.avgPrice)];

  const minX = Math.max(0, (xVals.length ? Math.min(...xVals) : 0) * 0.88);
  const maxX = (xVals.length ? Math.max(...xVals) : 100) * 1.06;
  const minY = (yVals.length ? Math.min(...yVals) : 0) * 0.9;
  const maxY = (yVals.length ? Math.max(...yVals) : 100000) * 1.06;

  const scaleX = (v: number) => pad.left + ((v - minX) / Math.max(1, maxX - minX)) * plotW;
  const scaleY = (v: number) => pad.top + plotH - ((v - minY) / Math.max(1, maxY - minY)) * plotH;

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * (maxX - minX));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * (maxY - minY));

  return (
    <div className="mining-chart-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} className="mining-svg" role="img" aria-label="Clusters K-Means">
        <rect x={pad.left} y={pad.top} width={plotW} height={plotH} rx="8" fill="#160e15" stroke="rgba(225,217,222,0.12)" />

        {yTicks.map((val, i) => {
          const y = scaleY(val);
          return (
            <g key={`cy-${i}`}>
              <line x1={pad.left} x2={pad.left + plotW} y1={y} y2={y} stroke="rgba(225,217,222,0.06)" />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="#a798a4" fontSize="10">
                {formatShortBRL(val)}
              </text>
            </g>
          );
        })}

        {xTicks.map((val, i) => {
          const x = scaleX(val);
          return (
            <g key={`cx-${i}`}>
              <line x1={x} x2={x} y1={pad.top} y2={pad.top + plotH} stroke="rgba(225,217,222,0.06)" />
              <text x={x} y={pad.top + plotH + 16} textAnchor="middle" fill="#a798a4" fontSize="10">
                {xAxis === 'daysOnLot' ? `${Math.round(val)} d` : `${Math.round(val / 1000)}k km`}
              </text>
            </g>
          );
        })}

        <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" fill="#b7a7b3" fontSize="11">
          {xAxis === 'daysOnLot' ? 'Tempo Médio em Pátio (dias)' : 'Quilometragem (km)'}
        </text>
        <text
          x={14}
          y={pad.top + plotH / 2}
          textAnchor="middle"
          fill="#b7a7b3"
          fontSize="11"
          transform={`rotate(-90 14 ${pad.top + plotH / 2})`}
        >
          Preço (R$)
        </text>

        {points.map((pt) => {
          const x = scaleX(xAxis === 'daysOnLot' ? pt.daysOnLot : pt.mileage);
          const y = scaleY(pt.price);
          const color = colorMap.get(pt.clusterId) ?? '#669C59';
          const dimmed = activeClusterId !== null && activeClusterId !== pt.clusterId;
          return (
            <circle
              key={pt.id}
              cx={x}
              cy={y}
              r={dimmed ? 3 : 4.2}
              fill={color}
              fillOpacity={dimmed ? 0.16 : 0.78}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() =>
                setHovered({
                  label: `${pt.model} ${pt.year} (${pt.state})`,
                  sub: `${formatBRL(pt.price)} · ${pt.daysOnLot.toFixed(0)} dias · ${(pt.mileage / 1000).toFixed(0)}k km`,
                  x,
                  y,
                })
              }
              onMouseLeave={() => setHovered(null)}
            />
          );
        })}

        {/* Centróides dos clusters */}
        {clusters.map((c) => {
          const cx = scaleX(xAxis === 'daysOnLot' ? c.centroid.avgDaysOnLot : c.centroid.avgMileage);
          const cy = scaleY(c.centroid.avgPrice);
          const dimmed = activeClusterId !== null && activeClusterId !== c.id;
          return (
            <g
              key={`centroid-${c.id}`}
              opacity={dimmed ? 0.25 : 1}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() =>
                setHovered({
                  label: `Centróide: ${c.name}`,
                  sub: `Média ${formatBRL(c.centroid.avgPrice)} · ${c.centroid.avgDaysOnLot}d · ${c.count} carros`,
                  x: cx,
                  y: cy,
                })
              }
              onMouseLeave={() => setHovered(null)}
            >
              <circle cx={cx} cy={cy} r={11} fill="#120b12" stroke={c.color} strokeWidth="2.5" />
              <line x1={cx - 5} x2={cx + 5} y1={cy} y2={cy} stroke="#ffffff" strokeWidth="2" />
              <line x1={cx} x2={cx} y1={cy - 5} y2={cy + 5} stroke="#ffffff" strokeWidth="2" />
            </g>
          );
        })}

        {hovered && (
          <g transform={`translate(${Math.min(Math.max(hovered.x - 105, pad.left), width - 225)}, ${Math.max(hovered.y - 52, 8)})`}>
            <rect width="215" height="40" rx="6" fill="#261b25" stroke="rgba(225,217,222,0.35)" />
            <text x="10" y="16" fill="#ffffff" fontSize="11" fontWeight="600">
              {hovered.label}
            </text>
            <text x="10" y="31" fill="#d1c5cd" fontSize="10">
              {hovered.sub}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

/* ── 3. Gráfico Curva do Cotovelo (Elbow Method) ─────────────────────────── */

export function ElbowCurveChart({
  points,
  selectedK,
  onSelectK,
}: {
  points: ElbowPoint[];
  selectedK: number;
  onSelectK: (k: number) => void;
}) {
  if (!points.length) return null;
  const width = 340;
  const height = 210;
  const pad = { top: 20, right: 20, bottom: 34, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const minI = Math.min(...points.map((p) => p.inertia)) * 0.9;
  const maxI = Math.max(...points.map((p) => p.inertia)) * 1.05;
  const minK = points[0].k;
  const maxK = points[points.length - 1].k;

  const scaleX = (k: number) => pad.left + ((k - minK) / Math.max(1, maxK - minK)) * plotW;
  const scaleY = (v: number) => pad.top + plotH - ((v - minI) / Math.max(1, maxI - minI)) * plotH;

  const pathD = points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${scaleX(p.k).toFixed(1)} ${scaleY(p.inertia).toFixed(1)}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mining-svg" role="img" aria-label="Curva do Cotovelo K-Means">
      <rect x={pad.left} y={pad.top} width={plotW} height={plotH} rx="6" fill="#160e15" stroke="rgba(225,217,222,0.1)" />
      <path d={pathD} fill="none" stroke="#669C59" strokeWidth="2.5" />
      {points.map((p) => {
        const cx = scaleX(p.k);
        const cy = scaleY(p.inertia);
        const active = p.k === selectedK;
        return (
          <g key={p.k} style={{ cursor: 'pointer' }} onClick={() => onSelectK(p.k)}>
            <circle
              cx={cx}
              cy={cy}
              r={active ? 7 : 5}
              fill={active ? '#f6ad55' : '#669C59'}
              stroke="#120b12"
              strokeWidth="1.5"
            />
            <text x={cx} y={pad.top + plotH + 16} textAnchor="middle" fill={active ? '#f6ad55' : '#b7a7b3'} fontSize="11" fontWeight={active ? '700' : '400'}>
              k={p.k}
            </text>
            <text x={cx} y={cy - 10} textAnchor="middle" fill="#d1c5cd" fontSize="9">
              {p.inertia.toFixed(0)}
            </text>
          </g>
        );
      })}
      <text x={pad.left - 8} y={pad.top + 10} textAnchor="end" fill="#a798a4" fontSize="9">
        Inércia
      </text>
    </svg>
  );
}
