import React, { useState } from 'react';
import { X, Search, Car, ArrowUpRight } from 'lucide-react';
import { searchVehicles } from '../services/api';
import type { BuyListRecommendation, VehicleModel } from '../types';

interface VehicleSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectRecommendation?: (item: BuyListRecommendation) => void;
}

export const VehicleSearchModal: React.FC<VehicleSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectRecommendation,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<VehicleModel[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);

  if (!isOpen) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setHasSearched(true);
    try {
      const data = await searchVehicles(query);
      setResults(data || []);
    } catch (err) {
      console.error('Erro ao buscar veículos:', err);
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectModel = (v: VehicleModel) => {
    if (onSelectRecommendation) {
      const rec: BuyListRecommendation = {
        vehicleModelId: v.id,
        rank: 1,
        brand: v.brand,
        model: v.model,
        version: v.version,
        modelYear: v.modelYear,
        category: v.category,
        regionDDD: '11',
        giroScore: 75,
        timeToSellDays: 20,
        activeSupplyCount: 10,
        salesVolume30d: 15,
        suggestedBuyPriceMin: 0,
        suggestedBuyPriceMax: 0,
        avgMarketPrice: 0,
        statusLabel: 'Médio Giro',
        statusCode: 'medium',
        fipeText: v.fipeCode ? `FIPE: ${v.fipeCode}` : 'FIPE: Sob Consulta',
        verdict: `Modelo ${v.brand} ${v.model} selecionado para inspeção.`,
        trendChartData: [10, 12, 14, 15, 15],
      };
      onSelectRecommendation(rec);
    }
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px',
      }}
    >
      <div
        className="glass-card"
        style={{
          width: '100%',
          maxWidth: '680px',
          padding: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, fontFamily: 'var(--font-display)', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Search size={20} color="var(--accent-primary)" />
            Busca Reativa de Modelos & Densidade Concorrencial
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '12px' }}>
          <input
            type="text"
            placeholder="Digite marca, modelo ou ano (ex: Onix, Corolla 2021, HB20...)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              background: 'var(--bg-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '12px 16px',
              color: 'var(--text-main)',
              fontSize: '0.875rem',
              outline: 'none',
            }}
          />
          <button
            type="submit"
            style={{
              background: 'var(--accent-primary)',
              color: '#fff',
              border: 'none',
              borderRadius: '10px',
              padding: '0 20px',
              fontWeight: 600,
              fontSize: '0.875rem',
              cursor: 'pointer',
            }}
          >
            {loading ? 'Buscando...' : 'Buscar'}
          </button>
        </form>

        <div style={{ maxHeight: '380px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {!hasSearched && (
            <div style={{ textAlign: 'center', padding: '30px 0', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Digite o modelo acima para visualizar indicadores de Time-to-Sell e concorrência ativa.
            </div>
          )}

          {hasSearched && results.length === 0 && !loading && (
            <div style={{ textAlign: 'center', padding: '30px 0', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              Nenhum veículo encontrado no catálogo para a busca informada.
            </div>
          )}

          {results.map((vehicle) => (
            <div
              key={vehicle.id}
              style={{
                background: 'rgba(255, 255, 255, 0.02)',
                border: '1px solid var(--border-color)',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '220px' }}>
                <div style={{ background: 'rgba(242, 27, 63, 0.1)', padding: '10px', borderRadius: '10px', color: 'var(--accent-primary)' }}>
                  <Car size={20} />
                </div>
                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-main)' }}>
                    {vehicle.brand} {vehicle.model}
                  </h4>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {vehicle.version} • {vehicle.modelYear} | FIPE: {vehicle.fipeCode || 'Cadastrado'}
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                <button
                  onClick={() => handleSelectModel(vehicle)}
                  style={{
                    background: 'var(--accent-hover)',
                    border: '1px solid rgba(242, 27, 63, 0.3)',
                    color: 'var(--accent-primary)',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  Inspecionar <ArrowUpRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
