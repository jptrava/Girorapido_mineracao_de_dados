import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { Dashboard } from './pages/Dashboard';
import { VehicleSearchModal } from './components/VehicleSearchModal';
import type { BuyListRecommendation } from './types';

export const App: React.FC = () => {
  const [selectedRegion, setSelectedRegion] = useState('alto-tiete');
  const [selectedMaxPrice, setSelectedMaxPrice] = useState(0);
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
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ maxWidth: '1400px', width: '100%', margin: '0 auto', padding: '1.5rem 1.5rem 3rem 1.5rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Header
          selectedRegion={selectedRegion}
          onRegionChange={setSelectedRegion}
          selectedMaxPrice={selectedMaxPrice}
          onMaxPriceChange={setSelectedMaxPrice}
          onOpenSearch={() => setIsSearchOpen(true)}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
        />

        <main style={{ flex: 1, marginTop: '1.5rem' }}>
          <Dashboard
            selectedRegion={selectedRegion}
            selectedMaxPrice={selectedMaxPrice}
            selectedRecommendationFromSearch={selectedRecommendationFromSearch}
          />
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
