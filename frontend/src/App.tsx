import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { VehicleSearchModal } from './components/VehicleSearchModal';
import type { BuyListRecommendation } from './types';

export const App: React.FC = () => {
  const [selectedRegion, setSelectedRegion] = useState('alto-tiete');
  const [selectedMaxPrice, setSelectedMaxPrice] = useState(0);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [selectedRecommendationFromSearch, setSelectedRecommendationFromSearch] =
    useState<BuyListRecommendation | null>(null);

  useEffect(() => {
    if (isDarkMode) {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  }, [isDarkMode]);

  const toggleTheme = () => {
    setIsDarkMode((prev) => !prev);
  };

  const handleSelectRecommendationFromSearch = (rec: BuyListRecommendation) => {
    setSelectedRecommendationFromSearch(rec);
    setActiveTab('dashboard');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Header
        selectedRegion={selectedRegion}
        onRegionChange={setSelectedRegion}
        selectedMaxPrice={selectedMaxPrice}
        onMaxPriceChange={setSelectedMaxPrice}
        onOpenSearch={() => setIsSearchOpen(true)}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
      />

      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />
        <main style={{ flex: 1, minWidth: 0 }}>
          {(activeTab === 'dashboard' || activeTab === 'buylist') && (
            <Dashboard
              selectedRegion={selectedRegion}
              selectedMaxPrice={selectedMaxPrice}
              selectedRecommendationFromSearch={selectedRecommendationFromSearch}
            />
          )}
          {activeTab === 'search' && (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Clique no botão abaixo ou use a busca no cabeçalho para consultar a densidade concorrencial de qualquer modelo.
              <br />
              <br />
              <button
                onClick={() => setIsSearchOpen(true)}
                style={{
                  background: 'var(--accent-primary)',
                  color: '#fff',
                  border: 'none',
                  padding: '10px 20px',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Abrir Busca Reativa de Modelos
              </button>
            </div>
          )}
          {activeTab === 'analytics' && (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Módulo de Análise Avançada de Liquidez Regional e Métricas Históricas de Venda.
            </div>
          )}
        </main>
      </div>

      <VehicleSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSelectRecommendation={handleSelectRecommendationFromSearch}
      />
    </div>
  );
};

export default App;
