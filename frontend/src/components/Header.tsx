import React from 'react';
import { Search, Zap, SlidersHorizontal, Bell } from 'lucide-react';

interface HeaderProps {
  selectedRegion: string;
  onRegionChange: (region: string) => void;
  onOpenSearch: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  selectedRegion,
  onRegionChange,
  onOpenSearch,
}) => {
  return (
    <header className="glass-card" style={{ padding: '16px 24px', margin: '16px 24px 0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{ background: 'var(--accent-primary)', width: '36px', height: '36px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
            <Zap size={20} />
          </div>
          <div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', fontWeight: 800, letterSpacing: '-0.5px', color: 'var(--text-main)' }}>
              GIRO<span style={{ color: 'var(--accent-primary)' }}>RÁPIDO</span>
            </h1>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '-2px' }}>
              Motor de Liquidez e Inteligência de Compra
            </span>
          </div>
        </div>
      </div>

      <div style={{ flex: 1, maxWidth: '480px', position: 'relative' }}>
        <button
          onClick={onOpenSearch}
          style={{
            width: '100%',
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '10px 16px',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            cursor: 'pointer',
            fontSize: '0.875rem',
            textAlign: 'left',
          }}
        >
          <Search size={18} color="var(--text-muted)" />
          <span>Buscar modelo, marca ou código FIPE...</span>
          <span style={{ marginLeft: 'auto', background: 'rgba(255,255,255,0.08)', padding: '2px 8px', borderRadius: '6px', fontSize: '0.75rem' }}>Ctrl + K</span>
        </button>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <SlidersHorizontal size={16} color="var(--text-muted)" />
          <select
            value={selectedRegion}
            onChange={(e) => onRegionChange(e.target.value)}
            style={{
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '8px 12px',
              color: 'var(--text-main)',
              fontSize: '0.875rem',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="11">DDD 11 (São Paulo - Capital)</option>
            <option value="19">DDD 19 (Campinas / RMC)</option>
            <option value="21">DDD 21 (Rio de Janeiro)</option>
            <option value="31">DDD 31 (Belo Horizonte)</option>
            <option value="41">DDD 41 (Curitiba)</option>
          </select>
        </div>

        <button
          style={{
            background: 'rgba(255, 255, 255, 0.04)',
            border: '1px solid var(--border-color)',
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-main)',
            cursor: 'pointer',
          }}
        >
          <Bell size={18} />
        </button>
      </div>
    </header>
  );
};
