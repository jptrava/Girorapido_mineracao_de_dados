import React from 'react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import type { ChartData } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import type { BuyListRecommendation } from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

interface LiquidityChartProps {
  items: BuyListRecommendation[];
}

export const LiquidityChart: React.FC<LiquidityChartProps> = ({ items }) => {
  const topItems = items.slice(0, 7);

  const data: ChartData<'bar'> = {
    labels: topItems.map((item) => `${item.brand} ${item.model}`),
    datasets: [
      {
        label: 'GiroScore (0-100)',
        data: topItems.map((item) => item.giroScore),
        backgroundColor: 'rgba(16, 185, 129, 0.75)',
        borderColor: '#10b981',
        borderWidth: 1,
        borderRadius: 6,
      },
      {
        label: 'Tempo Médio de Venda (dias)',
        data: topItems.map((item) => item.timeToSellDays),
        backgroundColor: 'rgba(242, 27, 63, 0.75)',
        borderColor: '#f21b3f',
        borderWidth: 1,
        borderRadius: 6,
      },
    ],
  };

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
        labels: {
          color: '#94a3b8',
          font: {
            family: 'Plus Jakarta Sans',
            size: 12,
          },
        },
      },
      tooltip: {
        backgroundColor: '#0c0d16',
        titleColor: '#f8fafc',
        bodyColor: '#94a3b8',
        borderColor: 'rgba(255, 255, 255, 0.1)',
        borderWidth: 1,
      },
    },
    scales: {
      x: {
        ticks: { color: '#94a3b8' },
        grid: { color: 'rgba(255, 255, 255, 0.03)' },
      },
      y: {
        ticks: { color: '#94a3b8' },
        grid: { color: 'rgba(255, 255, 255, 0.03)' },
      },
    },
  };

  return (
    <div className="glass-card" style={{ padding: '20px', height: '340px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <h3 style={{ fontSize: '1rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--text-main)' }}>
          Comparativo de GiroScore vs. Tempo no Pátio (Top Modelos)
        </h3>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Região DDD Ativa</span>
      </div>
      <div style={{ flex: 1, position: 'relative' }}>
        <Bar data={data} options={options} />
      </div>
    </div>
  );
};
