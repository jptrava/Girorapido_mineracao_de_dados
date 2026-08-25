import React from 'react';
import { Search } from 'lucide-react';
import type { BuyListRecommendation } from '../types';

interface BuyListTableProps {
  items: BuyListRecommendation[];
  selectedItem: BuyListRecommendation | null;
  onSelectModel: (item: BuyListRecommendation) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  statusFilter: string;
  onStatusFilterChange: (status: string) => void;
  periodFilter: string;
  onPeriodFilterChange: (period: string) => void;
}

export const BuyListTable: React.FC<BuyListTableProps> = ({
  items,
  selectedItem,
  onSelectModel,
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  periodFilter,
  onPeriodFilterChange,
}) => {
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

  return (
    <div className="glass-card" style={{ padding: '2rem' }}>
      {/* Box Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '1.75rem',
          flexWrap: 'wrap',
          gap: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h3
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.35rem',
              fontWeight: 700,
              color: 'var(--text-main)',
              marginBottom: '0.3rem',
              letterSpacing: '-0.01em',
            }}
          >
            Ranking de Giro Inteligente
          </h3>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Selecione um carro para inspecionar os detalhes e tendências de giro local
          </p>
        </div>

        {/* Toolbar Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          {/* Search Input */}
          <div style={{ position: 'relative' }}>
            <Search
              size={14}
              color="var(--text-muted)"
              style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
            />
            <input
              type="text"
              placeholder="Pesquisar veículo..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              style={{
                background: 'var(--bg-primary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-main)',
                padding: '0.5rem 1rem 0.5rem 2.2rem',
                borderRadius: '9999px',
                fontSize: '0.75rem',
                fontWeight: 500,
                outline: 'none',
                width: '190px',
              }}
            />
          </div>

          {/* Filter Tabs */}
          <div className="filter-tabs">
            <button
              className={`filter-btn ${statusFilter === 'all' ? 'active' : ''}`}
              onClick={() => onStatusFilterChange('all')}
            >
              Todos
            </button>
            <button
              className={`filter-btn ${statusFilter === 'hot' ? 'active' : ''}`}
              onClick={() => onStatusFilterChange('hot')}
            >
              Alto Giro
            </button>
            <button
              className={`filter-btn ${statusFilter === 'medium' ? 'active' : ''}`}
              onClick={() => onStatusFilterChange('medium')}
            >
              Médio Giro
            </button>
            <button
              className={`filter-btn ${statusFilter === 'cold' ? 'active' : ''}`}
              onClick={() => onStatusFilterChange('cold')}
            >
              Baixo Giro
            </button>
          </div>

          {/* Period Filter */}
          <div>
            <select
              value={periodFilter}
              onChange={(e) => onPeriodFilterChange(e.target.value)}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-main)',
                padding: '0.5rem 1.2rem',
                borderRadius: '9999px',
                fontSize: '0.75rem',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value="30d">Últimos 30 dias</option>
              <option value="7d">Últimos 7 dias</option>
              <option value="90d">Últimos 3 meses</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead>
            <tr>
              <th style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>
                Pos
              </th>
              <th style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>
                Veículo
              </th>
              <th style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>
                Tempo de Pátio
              </th>
              <th style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>
                Saídas ({periodFilter})
              </th>
              <th style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>
                Estoque Concorrente
              </th>
              <th style={{ padding: '1rem 1.25rem', color: 'var(--text-muted)', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, borderBottom: '1px solid var(--border-color)' }}>
                Status Giro
              </th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Nenhum veículo encontrado para os filtros selecionados.
                </td>
              </tr>
            ) : (
              items.map((car) => {
                const isSelected = selectedItem?.vehicleModelId === car.vehicleModelId;
                return (
                  <tr
                    key={car.vehicleModelId}
                    className={`row-fade-in ${isSelected ? 'active-row' : ''}`}
                    onClick={() => onSelectModel(car)}
                    style={{
                      cursor: 'pointer',
                      borderBottom: '1px solid var(--border-color)',
                      transition: 'background-color 0.2s ease',
                    }}
                  >
                    <td style={{ padding: '1.15rem 1.25rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      #{car.rank}
                    </td>
                    <td style={{ padding: '1.15rem 1.25rem' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                        {car.brand} {car.model}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {car.version} • {car.modelYear}
                      </div>
                    </td>
                    <td style={{ padding: '1.15rem 1.25rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {car.timeToSellDays} dias
                    </td>
                    <td style={{ padding: '1.15rem 1.25rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {car.salesVolume30d} unid.
                    </td>
                    <td style={{ padding: '1.15rem 1.25rem', color: 'var(--text-muted)' }}>
                      {car.activeSupplyCount} unid.
                    </td>
                    <td style={{ padding: '1.15rem 1.25rem' }}>
                      <span className={`badge-status ${getStatusClass(car.statusCode)}`}>
                        {car.statusLabel}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
