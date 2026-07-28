import React from 'react';
import { Flame, ArrowUpRight, TrendingUp } from 'lucide-react';
import type { BuyListRecommendation } from '../types';

interface BuyListTableProps {
  items: BuyListRecommendation[];
  onSelectModel: (item: BuyListRecommendation) => void;
}

export const BuyListTable: React.FC<BuyListTableProps> = ({ items, onSelectModel }) => {
  const formatCurrency = (val: number) => {
    return val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  };

  return (
    <div className="glass-card" style={{ padding: '20px', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.125rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Flame size={20} color="var(--accent-primary)" />
            BuyList Recomendada - Top Oportunidades de Compra
          </h2>
          <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Ranking gerado com base na velocidade de venda, oferta ativa e volume de negócios regionais.
          </p>
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              <th style={{ padding: '12px 16px' }}># Rank</th>
              <th style={{ padding: '12px 16px' }}>Veículo / Versão</th>
              <th style={{ padding: '12px 16px' }}>Categoria</th>
              <th style={{ padding: '12px 16px' }}>GiroScore</th>
              <th style={{ padding: '12px 16px' }}>Tempo Médio Venda</th>
              <th style={{ padding: '12px 16px' }}>Faixa Compra Sugerida</th>
              <th style={{ padding: '12px 16px' }}>Preço Médio Mercado</th>
              <th style={{ padding: '12px 16px', textAlign: 'right' }}>Ação</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const isTopGiro = item.giroScore >= 80;
              return (
                <tr
                  key={item.vehicleModelId || index}
                  style={{
                    borderBottom: '1px solid var(--border-color)',
                    transition: 'background-color 0.2s ease',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.02)')}
                  onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                >
                  <td style={{ padding: '14px 16px', fontWeight: 700, color: 'var(--text-muted)' }}>
                    #{index + 1}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--text-main)' }}>
                      {item.brand} {item.model}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {item.version} • {item.modelYear}
                    </div>
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-muted)' }}>
                    {item.category}
                  </td>
                  <td style={{ padding: '14px 16px' }}>
                    <span className={`badge ${isTopGiro ? 'badge-high-giro' : 'badge-warning'}`}>
                      <TrendingUp size={12} />
                      {item.giroScore.toFixed(1)} / 100
                    </span>
                  </td>
                  <td style={{ padding: '14px 16px', fontWeight: 600, color: 'var(--text-main)' }}>
                    {item.timeToSellDays} dias
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--success)', fontWeight: 600 }}>
                    {formatCurrency(item.suggestedBuyPriceMin)} - {formatCurrency(item.suggestedBuyPriceMax)}
                  </td>
                  <td style={{ padding: '14px 16px', color: 'var(--text-muted)' }}>
                    {formatCurrency(item.avgMarketPrice)}
                  </td>
                  <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                    <button
                      onClick={() => onSelectModel(item)}
                      style={{
                        background: 'var(--accent-hover)',
                        border: '1px solid rgba(242, 27, 63, 0.3)',
                        color: 'var(--accent-primary)',
                        padding: '6px 12px',
                        borderRadius: '8px',
                        fontWeight: 600,
                        fontSize: '0.75rem',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      Analisar <ArrowUpRight size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
