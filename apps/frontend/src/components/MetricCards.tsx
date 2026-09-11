import { motion } from 'motion/react';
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
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 14v-4" />
          <path d="M3.34 19a10 10 0 1 1 17.32 0" />
        </svg>
      ),
      label: 'Tempo Médio de Pátio',
      value: detail.avgDaysOnMarket != null ? `${Math.round(detail.avgDaysOnMarket)} dias` : '—',
      accent: true,
      sub: 'Velocidade de venda',
    },
    {
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <line x1="12" y1="1" x2="12" y2="23" />
          <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
        </svg>
      ),
      label: 'Preço Médio de Anúncio',
      value: formatCurrency(detail.avgPrice),
      accent: false,
      sub: 'Média de mercado',
    },
    {
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="23 18 13.5 8.5 8.5 13.5 1 6" />
          <polyline points="17 18 23 18 23 12" />
        </svg>
      ),
      label: 'Piso de Mercado',
      value: formatCurrency(detail.minPrice),
      accent: false,
      sub: 'Menor valor ofertado',
    },
    {
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <polyline points="23 6 13.5 15.5 8.5 10.5 1 18" />
          <polyline points="17 6 23 6 23 12" />
        </svg>
      ),
      label: 'Teto de Mercado',
      value: formatCurrency(detail.maxPrice),
      accent: false,
      sub: 'Maior valor ofertado',
    },
    {
      icon: (
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      ),
      label: 'Ofertas em Lojas',
      value: String(detail.activeListingsCount),
      accent: false,
      sub: 'Concorrentes ativos',
    },
  ];

  return (
    <div className="metrics-grid">
      {metrics.map((m, idx) => (
        <motion.div
          className="metric-card"
          key={m.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: idx * 0.05 }}
          whileHover={{ y: -2, transition: { duration: 0.15 } }}
        >
          <div className="metric-card__header">
            <span className="metric-card__icon">{m.icon}</span>
            <span className="metric-card__label">{m.label}</span>
          </div>
          <span
            className={`metric-card__value ${m.accent ? 'metric-card__value--accent' : ''} ${
              m.label.includes('Preço') || m.label.includes('Piso') || m.label.includes('Teto')
                ? 'metric-card__value--money'
                : ''
            }`}
          >
            {m.value}
          </span>
          <span className="metric-card__sub">{m.sub}</span>
        </motion.div>
      ))}
    </div>
  );
}
