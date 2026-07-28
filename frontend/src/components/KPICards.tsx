import React from 'react';
import { Clock, ShoppingCart, Warehouse, TrendingUp, ArrowDown, ArrowUp } from 'lucide-react';

interface KPICardsProps {
  avgGiroDays: number;
  sales30dCount: number;
  activeStockCount: number;
  giroScore: number;
  selectedRegionName: string;
}

export const KPICards: React.FC<KPICardsProps> = ({
  avgGiroDays,
  sales30dCount,
  activeStockCount,
  giroScore,
  selectedRegionName,
}) => {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '1.5rem',
      }}
    >
      {/* KPI 1: Giro Médio */}
      <div className="glass-card" style={{ padding: '1.5rem', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            GIRO MÉDIO DA REGIÃO
          </span>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <Clock size={16} />
          </div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>
          {avgGiroDays.toFixed(1)} Dias
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ color: 'var(--success)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            <ArrowDown size={12} /> -2.1 dias
          </span>
          <span>vs. média nacional (24d)</span>
        </div>
      </div>

      {/* KPI 2: Vendas Regionais */}
      <div className="glass-card" style={{ padding: '1.5rem', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            VENDAS REGIONAIS (30D)
          </span>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <ShoppingCart size={16} />
          </div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>
          {sales30dCount.toLocaleString('pt-BR')}
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ color: 'var(--success)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            <ArrowUp size={12} /> +12.4%
          </span>
          <span>saídas (B2C) registradas</span>
        </div>
      </div>

      {/* KPI 3: Estoque Ativo Concorrente */}
      <div className="glass-card" style={{ padding: '1.5rem', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            ESTOQUE ATIVO CONCORRENTE
          </span>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <Warehouse size={16} />
          </div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>
          {activeStockCount.toLocaleString('pt-BR')}
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ color: 'var(--danger)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            <ArrowDown size={12} /> -4.2%
          </span>
          <span>anúncios ativos na região</span>
        </div>
      </div>

      {/* KPI 4: GiroRapido Score */}
      <div className="glass-card" style={{ padding: '1.5rem', position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            GIRO RAPIDO SCORE
          </span>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            <TrendingUp size={16} />
          </div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.5rem', letterSpacing: '-0.02em' }}>
          {Math.round(giroScore)}/100
        </div>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ color: 'var(--success)', fontWeight: 600 }}>Mercado Aquecido</span>
          <span>• {selectedRegionName}</span>
        </div>
      </div>
    </div>
  );
};
