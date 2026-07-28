import React from 'react';
import { Flame, Clock, Car, TrendingUp } from 'lucide-react';

interface KPICardsProps {
  highGiroCount: number;
  avgDaysToSell: number;
  activeListingsCount: number;
  sales30dCount: number;
}

export const KPICards: React.FC<KPICardsProps> = ({
  highGiroCount,
  avgDaysToSell,
  activeListingsCount,
  sales30dCount,
}) => {
  const cards = [
    {
      title: 'Modelos de Alto Giro (Score ≥ 80)',
      value: highGiroCount,
      unit: 'modelos recomendados',
      icon: Flame,
      color: 'var(--success)',
      change: '+14% esta semana',
    },
    {
      title: 'Tempo Médio de Venda (Time-to-Sell)',
      value: `${avgDaysToSell} dias`,
      unit: 'no DDD selecionado',
      icon: Clock,
      color: '#3b82f6',
      change: '-3.5 dias vs média do mercado',
    },
    {
      title: 'Oferta Ativa Monitorada',
      value: activeListingsCount.toLocaleString('pt-BR'),
      unit: 'anúncios únicos capturados',
      icon: Car,
      color: 'var(--warning)',
      change: 'Atualizado em tempo real',
    },
    {
      title: 'Volume Estimado de Vendas (30d)',
      value: sales30dCount.toLocaleString('pt-BR'),
      unit: 'unidades vendidas',
      icon: TrendingUp,
      color: 'var(--accent-primary)',
      change: 'Alta liquidez regional',
    },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
      {cards.map((card, idx) => {
        const Icon = card.icon;
        return (
          <div key={idx} className="glass-card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                {card.title}
              </span>
              <div style={{ background: `${card.color}15`, border: `1px solid ${card.color}30`, padding: '8px', borderRadius: '10px', color: card.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon size={18} />
              </div>
            </div>
            <div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, fontFamily: 'var(--font-display)', color: 'var(--text-main)' }}>
                {card.value}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                {card.unit}
              </div>
            </div>
            <div style={{ fontSize: '0.75rem', fontWeight: 600, color: card.color, paddingTop: '8px', borderTop: '1px solid var(--border-color)' }}>
              {card.change}
            </div>
          </div>
        );
      })}
    </div>
  );
};
