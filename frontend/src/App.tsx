import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { VehicleSearchModal } from './components/VehicleSearchModal';

export const App: React.FC = () => {
  const [selectedRegion, setSelectedRegion] = useState('alto-tiete');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);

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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <Header
        selectedRegion={selectedRegion}
        onRegionChange={setSelectedRegion}
        onOpenSearch={() => setIsSearchOpen(true)}
        isDarkMode={isDarkMode}
        onToggleTheme={toggleTheme}
      />

      <div style={{ display: 'flex', flex: 1 }}>
        <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />
        <main style={{ flex: 1, minWidth: 0 }}>
          {activeTab === 'dashboard' && <Dashboard selectedRegion={selectedRegion} />}
          {activeTab === 'buylist' && <Dashboard selectedRegion={selectedRegion} />}
          {activeTab === 'search' && (
            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
              Clique na barra de busca superior ou no botão abaixo para pesquisar modelos por marca ou código FIPE.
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
                Abrir Pesquisa de Modelos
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

      <VehicleSearchModal isOpen={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
    </div>
  );
};

export default App;
