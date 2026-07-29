import React from 'react';
import { Search, Zap, Moon, Sun, SlidersHorizontal, DollarSign } from 'lucide-react';

interface HeaderProps {
  selectedRegion: string;
  onRegionChange: (region: string) => void;
  selectedMaxPrice: number;
  onMaxPriceChange: (price: number) => void;
  onOpenSearch: () => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  selectedRegion,
  onRegionChange,
  selectedMaxPrice,
  onMaxPriceChange,
  onOpenSearch,
  isDarkMode,
  onToggleTheme,
}) => {
  return (
    <header
      className="glass-card"
      style={{
        padding: '16px 28px',
        margin: '20px 24px 0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '20px',
        flexWrap: 'wrap',
      }}
    >
      {/* Logo Area */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div
          style={{
            background: 'var(--accent-primary)',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 2px 10px rgba(242, 27, 63, 0.4)',
          }}
        >
          <Zap size={20} />
        </div>
        <div>
          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.4rem',
              fontWeight: 800,
              letterSpacing: '-0.5px',
              color: 'var(--text-main)',
              lineHeight: '1.2',
            }}
          >
            GiroRápido
          </h1>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
            Inteligência de Giro Automotivo
          </span>
        </div>
      </div>

      {/* Quick Search Trigger */}
      <div style={{ flex: 1, maxWidth: '380px', position: 'relative' }}>
        <button
          onClick={onOpenSearch}
          style={{
            width: '100%',
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '9999px',
            padding: '10px 18px',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            cursor: 'pointer',
            fontSize: '0.8125rem',
            textAlign: 'left',
          }}
        >
          <Search size={16} color="var(--text-muted)" />
          <span>Pesquisar marca, modelo ou FIPE...</span>
          <span
            style={{
              marginLeft: 'auto',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              padding: '2px 8px',
              borderRadius: '6px',
              fontSize: '0.7rem',
              fontWeight: 600,
            }}
          >
            Ctrl + K
          </span>
        </button>
      </div>

      {/* Controls & Filters */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
        {/* Scrapers Live Badge */}
        <div
          style={{
            background: 'var(--bg-card)',
            color: 'var(--text-main)',
            border: '1px solid var(--border-color)',
            padding: '8px 16px',
            borderRadius: '9999px',
            fontSize: '0.75rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: 'var(--shadow)',
          }}
        >
          <span className="pulse-dot"></span>
          <span>Scrapers B2C Ativos</span>
        </div>

        {/* DDD Region Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <SlidersHorizontal size={14} color="var(--text-muted)" />
          <select
            value={selectedRegion}
            onChange={(e) => onRegionChange(e.target.value)}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)',
              padding: '8px 14px',
              borderRadius: '9999px',
              fontSize: '0.75rem',
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
              boxShadow: 'var(--shadow)',
            }}
          >
            <option value="alto-tiete">Alto Tietê (SP)</option>
            <option value="vale-paraiba">Vale do Paraíba (SP)</option>
            <option value="11">DDD 11 (São Paulo)</option>
            <option value="19">DDD 19 (Campinas)</option>
            <option value="21">DDD 21 (Rio de Janeiro)</option>
          </select>
        </div>

        {/* Max Price Filter Selector */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <DollarSign size={14} color="var(--text-muted)" />
          <select
            value={selectedMaxPrice}
            onChange={(e) => onMaxPriceChange(Number(e.target.value))}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-main)',
              padding: '8px 14px',
              borderRadius: '9999px',
              fontSize: '0.75rem',
              fontWeight: 600,
              outline: 'none',
              cursor: 'pointer',
              boxShadow: 'var(--shadow)',
            }}
          >
            <option value={0}>Todos os Preços</option>
            <option value={50000}>Até R$ 50.000</option>
            <option value={75000}>Até R$ 75.000</option>
            <option value={100000}>Até R$ 100.000</option>
            <option value={150000}>Até R$ 150.000</option>
          </select>
        </div>

        {/* Theme Toggle */}
        <button
          onClick={onToggleTheme}
          aria-label="Alternar Tema"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-main)',
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: 'var(--shadow)',
          }}
        >
          {isDarkMode ? <Sun size={18} color="#f59e0b" /> : <Moon size={18} color="var(--text-main)" />}
        </button>
      </div>
    </header>
  );
};
