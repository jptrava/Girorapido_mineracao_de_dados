import type { RankingDetail } from '../types';

interface MetricCardsProps {
  detail: RankingDetail;
}

function formatCurrency(value: number | null | undefined): string {
  if (value == null) return '—';
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

export default function MetricCards({ detail }: MetricCardsProps) {
  const metrics = [
    {
      icon: '⚡',
      label: 'Giro Médio',
      value: detail.avgDaysOnMarket != null ? `${Math.round(detail.avgDaysOnMarket)} dias` : '—',
      accent: true,
    },
    {
      icon: '💰',
      label: 'Preço Médio',
      value: formatCurrency(detail.avgPrice),
      accent: false,
    },
    {
      icon: '📉',
      label: 'Menor Preço',
      value: formatCurrency(detail.minPrice),
      accent: false,
    },
    {
      icon: '📈',
      label: 'Maior Preço',
      value: formatCurrency(detail.maxPrice),
      accent: false,
    },
    {
      icon: '📋',
      label: 'Anúncios Ativos',
      value: String(detail.activeListingsCount),
      accent: false,
    },
  ];

  return (
    <div className="metrics-grid">
      {metrics.map((m) => (
        <div className="metric-card" key={m.label}>
          <span className="metric-card__icon">{m.icon}</span>
          <span className="metric-card__label">{m.label}</span>
          <span
            className={`metric-card__value ${m.accent ? 'metric-card__value--accent' : ''} ${
              m.label.includes('Preço') ? 'metric-card__value--money' : ''
            }`}
          >
            {m.value}
          </span>
        </div>
      ))}
    </div>
  );
}
