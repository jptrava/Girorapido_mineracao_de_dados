import React, { useEffect, useState } from 'react';
import { KPICards } from '../components/KPICards';
import { DetailCard } from '../components/DetailCard';
import { BuyListTable } from '../components/BuyListTable';
import { getBuyListRecommendations } from '../services/api';
import type { BuyListRecommendation } from '../types';

interface DashboardProps {
  selectedRegion: string;
  selectedMaxPrice: number;
  selectedRecommendationFromSearch?: BuyListRecommendation | null;
}

export const Dashboard: React.FC<DashboardProps> = ({
  selectedRegion,
  selectedMaxPrice,
  selectedRecommendationFromSearch,
}) => {
  const [items, setItems] = useState<BuyListRecommendation[]>([]);
  const [selectedItem, setSelectedItem] = useState<BuyListRecommendation | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('30d');
  const [loading, setLoading] = useState(false);

  // Sync recommendation selected from external search modal
  useEffect(() => {
    if (selectedRecommendationFromSearch) {
      setSelectedItem(selectedRecommendationFromSearch);
      if (!items.some((i) => i.vehicleModelId === selectedRecommendationFromSearch.vehicleModelId)) {
        setItems((prev) => [selectedRecommendationFromSearch, ...prev]);
      }
    }
  }, [selectedRecommendationFromSearch]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const apiData = await getBuyListRecommendations(selectedRegion);
        if (apiData && apiData.length > 0) {
          setItems(apiData);
          setSelectedItem(apiData[0]);
        } else {
          setItems([]);
          setSelectedItem(null);
        }
      } catch (err) {
        console.error('Erro ao consultar a API backend.', err);
        setItems([]);
        setSelectedItem(null);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [selectedRegion]);

  // Multicriteria combined filtering
  const filteredItems = items.filter((car) => {
    // 1. Max Price Filter
    if (selectedMaxPrice > 0 && car.avgMarketPrice > selectedMaxPrice) {
      return false;
    }
    // 2. Status Filter
    if (statusFilter !== 'all' && car.statusCode !== statusFilter) {
      return false;
    }
    // 3. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = `${car.brand} ${car.model} ${car.version} ${car.category}`.toLowerCase();
      if (!matchName.includes(q)) return false;
    }
    return true;
  });

  const getRegionDisplayName = (region: string) => {
    switch (region) {
      case 'alto-tiete':
        return 'Alto Tietê (SP)';
      case 'vale-paraiba':
        return 'Vale do Paraíba (SP)';
      case '11':
        return 'DDD 11 (São Paulo)';
      case '19':
        return 'DDD 19 (Campinas)';
      case '21':
        return 'DDD 21 (Rio de Janeiro)';
      default:
        return 'Região Ativa';
    }
  };

  // Dynamic KPI calculations based on filtered dataset
  const activeItems = filteredItems.length > 0 ? filteredItems : items;
  const avgGiroDays = activeItems.length > 0 ? Math.round(
    activeItems.reduce((acc, curr) => acc + curr.timeToSellDays, 0) / activeItems.length
  ) : 0;
  const sales30dTotal = activeItems.reduce((acc, curr) => acc + curr.salesVolume30d, 0);
  const activeStockTotal = activeItems.reduce((acc, curr) => acc + curr.activeSupplyCount, 0);
  const regionGiroScore = activeItems.length > 0 ? Math.round(
    activeItems.reduce((acc, curr) => acc + curr.giroScore, 0) / activeItems.length
  ) : 0;

  const handleSelectModel = (item: BuyListRecommendation) => {
    setSelectedItem(item);
    const cardElement = document.getElementById('inspection-detail-card');
    if (cardElement) {
      cardElement.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {loading && (
        <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
          Carregando inteligência de mercado para {getRegionDisplayName(selectedRegion)}...
        </div>
      )}

      {/* Dynamic KPI Cards */}
      <KPICards
        avgGiroDays={avgGiroDays}
        sales30dCount={sales30dTotal}
        activeStockCount={activeStockTotal}
        giroScore={regionGiroScore}
        selectedRegionName={getRegionDisplayName(selectedRegion)}
      />

      {/* Selected Vehicle Inspection Card */}
      {selectedItem ? (
        <DetailCard item={selectedItem} />
      ) : (
        <div
          style={{
            padding: '2rem',
            textAlign: 'center',
            backgroundColor: 'var(--card-bg)',
            borderRadius: '12px',
            border: '1px dashed var(--border-color)',
            color: 'var(--text-muted)',
          }}
        >
          <div style={{ fontSize: '1.1rem', fontWeight: 600, marginBottom: '0.5rem', color: 'var(--text-main)' }}>
            Nenhum veículo em monitoramento nesta região
          </div>
          <div style={{ fontSize: '0.85rem' }}>
            Dispare a ingestão de anúncios via API para carregar a inteligência de mercado de {getRegionDisplayName(selectedRegion)}.
          </div>
        </div>
      )}

      {/* Interactive BuyList Table */}
      <BuyListTable
        items={filteredItems}
        selectedItem={selectedItem}
        onSelectModel={handleSelectModel}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        statusFilter={statusFilter}
        onStatusFilterChange={setStatusFilter}
        periodFilter={periodFilter}
        onPeriodFilterChange={setPeriodFilter}
      />

      <footer
        style={{
          textAlign: 'center',
          color: 'var(--text-muted)',
          fontSize: '0.8rem',
          marginTop: '1.5rem',
          paddingTop: '1.5rem',
          borderTop: '1px solid var(--border-color)',
        }}
      >
        GiroRápido • Inteligência de Giro Automotivo B2C • 2026
      </footer>
    </div>
  );
};
