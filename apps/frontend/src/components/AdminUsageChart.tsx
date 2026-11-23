import { useState } from 'react';

export interface DailyUsage {
  /** Dia no formato AAAA-MM-DD (fuso de São Paulo). */
  day: string;
  users: number;
}

interface AdminUsageChartProps {
  daily: DailyUsage[];
}

const dayLabel = (day: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', opts);

const accountsLabel = (n: number) => (n === 1 ? '1 conta' : `${n.toLocaleString('pt-BR')} contas`);

/** Escala com topo inteiro e par, para a linha do meio também cair num inteiro. */
function niceTop(max: number): number {
  if (max <= 1) return 2;
  const step = Math.ceil(max / 2);
  return step * 2;
}

/** Barras de contas que usaram o ranking por dia; uma série só, então sem legenda (o título do card a nomeia). */
export default function AdminUsageChart({ daily }: AdminUsageChartProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const top = niceTop(Math.max(0, ...daily.map((d) => d.users)));
  const ticks = [top, top / 2, 0];
  const point = hovered === null ? null : daily[hovered];

  if (daily.length === 0) return null;

  return (
    <div className="usage-chart">
      <div className="usage-chart__plot">
        <div className="usage-chart__grid" aria-hidden="true">
          {ticks.map((tick) => (
            <div key={tick} className="usage-chart__gridline">
              <span className="usage-chart__tick">{tick}</span>
            </div>
          ))}
        </div>

        <div className="usage-chart__bars" onMouseLeave={() => setHovered(null)}>
          {daily.map((d, i) => (
            <button
              key={d.day}
              type="button"
              className={`usage-chart__hit ${hovered === i ? 'usage-chart__hit--active' : ''}`}
              aria-label={`${dayLabel(d.day, { day: '2-digit', month: 'long' })}: ${accountsLabel(d.users)}`}
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
            >
              {d.users > 0 && <span className="usage-chart__bar" style={{ height: `${(d.users / top) * 100}%` }} />}
            </button>
          ))}
        </div>

        {point && hovered !== null && (
          <div
            className="usage-chart__tooltip"
            style={{ left: `${((hovered + 0.5) / daily.length) * 100}%` }}
            role="status"
          >
            <strong>{accountsLabel(point.users)}</strong>
            <span>{dayLabel(point.day, { weekday: 'short', day: '2-digit', month: 'short' })}</span>
          </div>
        )}
      </div>

      <div className="usage-chart__x" aria-hidden="true">
        <span>{dayLabel(daily[0].day, { day: '2-digit', month: 'short' })}</span>
        <span>{dayLabel(daily[Math.floor(daily.length / 2)].day, { day: '2-digit', month: 'short' })}</span>
        <span>Hoje</span>
      </div>
    </div>
  );
}
