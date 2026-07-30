import React, { useEffect, useState } from 'react';
import { Info, Sparkles } from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import type { ChartData } from 'chart.js';
import { Line } from 'react-chartjs-2';
import type { BuyListRecommendation } from '../types';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

interface DetailCardProps {
  item: BuyListRecommendation;
}

export const DetailCard: React.FC<DetailCardProps> = ({ item }) => {
  const [animateFlash, setAnimateFlash] = useState(false);

  useEffect(() => {
    setAnimateFlash(true);
    const timer = setTimeout(() => setAnimateFlash(false), 850);
    return () => clearTimeout(timer);
  }, [item.vehicleModelId]);

  const getStatusClass = (code: string) => {
    switch (code) {
      case 'hot':
        return 'status-hot';
      case 'medium':
        return 'status-medium';
      case 'cold':
        return 'status-cold';
      default:
        return 'status-hot';
    }
  };

  const chartData: ChartData<'line'> = {
    labels: ['M-4', 'M-3', 'M-2', 'M-1', 'Atual'],
    datasets: [
      {
        label: 'Tendência de Vendas (Unidades)',
        data: item.trendChartData || [80, 85, 90, 105, 120],
        borderColor: item.statusCode === 'cold' ? '#ef4444' : '#10b981',
        backgroundColor: item.statusCode === 'cold' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
        tension: 0.4,
        fill: true,
        pointRadius: 4,
        pointBackgroundColor: item.statusCode === 'cold' ? '#ef4444' : '#10b981',
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        display: false,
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
        ticks: { color: '#94a3b8', font: { size: 10 } },
        grid: { color: 'rgba(255, 255, 255, 0.03)' },
      },
      y: {
        ticks: { color: '#94a3b8', font: { size: 10 } },
        grid: { color: 'rgba(255, 255, 255, 0.03)' },
      },
    },
  };

  return (
    <div
      id="inspection-detail-card"
      className={`glass-card ${animateFlash ? 'detail-card-updated' : ''}`}
      style={{
        padding: '2.25rem',
        marginBottom: '2rem',
        scrollMarginTop: '100px',
        borderLeft: '4px solid var(--accent-primary)',
      }}
    >
      <div
        key={item.vehicleModelId}
        className="row-fade-in"
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)',
          gap: '2.5rem',
          alignItems: 'center',
        }}
      >
        {/* Detail Left Side */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '0.75rem', flexWrap: 'wrap' }}>
            <span className={`badge-status ${getStatusClass(item.statusCode)}`}>
              {item.statusLabel}
            </span>

          </div>

          <h2
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '2rem',
              fontWeight: 700,
              color: 'var(--text-main)',
              marginBottom: '0.5rem',
              letterSpacing: '-0.03em',
            }}
          >
            {item.brand} {item.model}
          </h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '1.75rem' }}>
            {item.version} • {item.category} • Ano: {item.modelYear} • {item.fipeText}
          </p>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '1rem',
              marginBottom: '1.75rem',
            }}
          >
            <div className="stat-item">
              <div className="stat-val">{item.timeToSellDays} Dias</div>
              <div className="stat-lbl">Tempo de Pátio</div>
            </div>
            <div className="stat-item">
              <div className="stat-val">{item.salesVolume30d} Unid.</div>
              <div className="stat-lbl">Saídas (30d)</div>
            </div>
            <div className="stat-item">
              <div className="stat-val">{item.activeSupplyCount} Unid.</div>
              <div className="stat-lbl">Estoque Concorrente</div>
            </div>
          </div>

          <div className="verdict-box">
            <Info size={20} color="var(--text-muted)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              <strong>Veredito da Inteligência:</strong> {item.verdict}
            </span>
          </div>
        </div>

        {/* Detail Right Side (Chart) */}
        <div style={{ height: '240px', position: 'relative' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '8px' }}>
            Evolução Histórica de Vendas (Últimos 5 Meses)
          </div>
          <div style={{ height: '200px', position: 'relative' }}>
            <Line data={chartData} options={chartOptions} />
          </div>
        </div>
      </div>
    </div>
  );
};
