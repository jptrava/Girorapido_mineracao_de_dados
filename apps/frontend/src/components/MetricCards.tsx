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

function formatDays(value: number | null | undefined): string {
  return value == null ? '—' : `${Math.round(value)} dias`;
}

export default function MetricCards({ detail }: MetricCardsProps) {
  const m = detail.metrics;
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
      label: 'Giro (mediana)',
      value: formatDays(m.medianDaysOnLot),
      accent: true,
      money: false,
      sub: m.avgDaysOnLot != null ? `Média ${formatDays(m.avgDaysOnLot)} · ${m.soldCount} vendas` : 'Sem vendas no período',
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
      label: 'Preço Mediano Anunciado',
      value: formatCurrency(m.medianPriceActive),
      accent: false,
      money: true,
      sub: `Média ${formatCurrency(m.avgPriceActive)}`,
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
      label: 'Preço Mediano de Saída',
      value: formatCurrency(m.medianPriceSold),
      accent: false,
      money: true,
      sub: 'Último preço dos vendidos',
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
      label: 'Faixa Anunciada',
      value: detail.priceRange.min != null
        ? `${formatCurrency(detail.priceRange.min)} – ${formatCurrency(detail.priceRange.max)}`
        : '—',
      accent: false,
      money: true,
      sub: 'Menor e maior oferta ativa',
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
      label: 'Estoque × Entradas',
      value: `${m.activeCount} ativos`,
      accent: false,
      money: false,
      sub: `${m.newCount} entradas no período · idade ${formatDays(m.medianStockAgeDays)}`,
    },
  ];

  return (
    <div className="metrics-grid">
      {metrics.map((card, idx) => (
        <motion.div
          className="metric-card"
          key={card.label}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: idx * 0.05 }}
          whileHover={{ y: -2, transition: { duration: 0.15 } }}
        >
          <div className="metric-card__header">
            <span className="metric-card__icon">{card.icon}</span>
            <span className="metric-card__label">{card.label}</span>
          </div>
          <span
            className={`metric-card__value ${card.accent ? 'metric-card__value--accent' : ''} ${
              card.money ? 'metric-card__value--money' : ''
            }`}
          >
            {card.value}
          </span>
          <span className="metric-card__sub">{card.sub}</span>
        </motion.div>
      ))}
    </div>
  );
}
