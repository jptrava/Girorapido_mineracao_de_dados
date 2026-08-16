import React, { useEffect, useState } from 'react';
import { KPICards } from '../components/KPICards';
import { DetailCard } from '../components/DetailCard';
import { BuyListTable } from '../components/BuyListTable';
import { getBuyListRecommendations, USE_MOCK_DATA } from '../services/api';
import type { BuyListRecommendation } from '../types';

interface DashboardProps {
  selectedRegion: string;
  selectedMaxPrice: number;
  selectedRecommendationFromSearch?: BuyListRecommendation | null;
}

const MOCK_CARS: BuyListRecommendation[] = [
  {
    vehicleModelId: '1',
    rank: 1,
    brand: 'Chevrolet',
    model: 'Onix 1.0 Flex LT',
    version: '1.0 LT Manual',
    modelYear: 2020,
    category: 'Hatch Compacto',
    regionDDD: 'alto-tiete',
    giroScore: 95,
    timeToSellDays: 14,
    activeSupplyCount: 42,
    salesVolume30d: 120,
    suggestedBuyPriceMin: 52000,
    suggestedBuyPriceMax: 54500,
    avgMarketPrice: 56400,
    statusLabel: 'Alto Giro',
    statusCode: 'hot',
    fipeText: 'Tabela FIPE: R$ 56.400',
    verdict:
      'O Chevrolet Onix LT é o carro com maior volume de saídas na região. A alta velocidade de giro combinada com estoque concorrente estável torna este veículo ideal para giro rápido.',
    trendChartData: [95, 104, 112, 115, 120],
  },
  {
    vehicleModelId: '2',
    rank: 2,
    brand: 'Hyundai',
    model: 'HB20 1.0 Comfort',
    version: '1.0 Comfort Sense',
    modelYear: 2019,
    category: 'Hatch Compacto',
    regionDDD: 'alto-tiete',
    giroScore: 91,
    timeToSellDays: 16,
    activeSupplyCount: 58,
    salesVolume30d: 98,
    suggestedBuyPriceMin: 49500,
    suggestedBuyPriceMax: 51800,
    avgMarketPrice: 53900,
    statusLabel: 'Alto Giro',
    statusCode: 'hot',
    fipeText: 'Tabela FIPE: R$ 53.900',
    verdict:
      'O Hyundai HB20 apresenta alto giro estável. Possui excelente fluxo de vendas regional e estoque ativo moderado nas lojas concorrentes.',
    trendChartData: [80, 85, 89, 94, 98],
  },
  {
    vehicleModelId: '3',
    rank: 3,
    brand: 'Ford',
    model: 'Ka 1.0 TiVCT SE',
    version: '1.0 SE Flex',
    modelYear: 2018,
    category: 'Hatch Compacto',
    regionDDD: 'alto-tiete',
    giroScore: 88,
    timeToSellDays: 18,
    activeSupplyCount: 35,
    salesVolume30d: 85,
    suggestedBuyPriceMin: 40000,
    suggestedBuyPriceMax: 42500,
    avgMarketPrice: 44200,
    statusLabel: 'Alto Giro',
    statusCode: 'hot',
    fipeText: 'Tabela FIPE: R$ 44.200',
    verdict:
      'O Ford Ka SE mantém um ritmo de giro muito forte no mercado profissional de lojas locais, com tempo médio de pátio estabilizado em 18 dias.',
    trendChartData: [70, 72, 78, 80, 85],
  },
  {
    vehicleModelId: '4',
    rank: 4,
    brand: 'Fiat',
    model: 'Argo 1.0 Drive Flex',
    version: '1.0 Drive Manual',
    modelYear: 2021,
    category: 'Hatch Compacto',
    regionDDD: 'alto-tiete',
    giroScore: 74,
    timeToSellDays: 22,
    activeSupplyCount: 76,
    salesVolume30d: 52,
    suggestedBuyPriceMin: 54000,
    suggestedBuyPriceMax: 57500,
    avgMarketPrice: 59800,
    statusLabel: 'Médio Giro',
    statusCode: 'medium',
    fipeText: 'Tabela FIPE: R$ 59.800',
    verdict:
      'O Fiat Argo apresenta um giro moderado. A densidade de estoque concorrente ativa (76 unidades) nas lojas vizinhas desacelera um pouco a velocidade de saída.',
    trendChartData: [60, 58, 55, 53, 52],
  },
  {
    vehicleModelId: '5',
    rank: 5,
    brand: 'Volkswagen',
    model: 'Gol 1.0 Trendline Flex',
    version: '1.0 Trendline',
    modelYear: 2020,
    category: 'Hatch Popular',
    regionDDD: 'alto-tiete',
    giroScore: 62,
    timeToSellDays: 15,
    activeSupplyCount: 92,
    salesVolume30d: 110,
    suggestedBuyPriceMin: 43000,
    suggestedBuyPriceMax: 46000,
    avgMarketPrice: 48900,
    statusLabel: 'Baixo Giro',
    statusCode: 'cold',
    fipeText: 'Tabela FIPE: R$ 48.900',
    verdict:
      'O Volkswagen Gol tem volume de vendas bom, porém a concorrência concorrente local é extrema (92 unidades ativas). Risco de encalhe se houver super-representação no pátio.',
    trendChartData: [115, 112, 108, 105, 110],
  },
  {
    vehicleModelId: '6',
    rank: 6,
    brand: 'Toyota',
    model: 'Corolla 2.0 XEi',
    version: '2.0 Flex Direct',
    modelYear: 2021,
    category: 'Sedã Médio',
    regionDDD: 'alto-tiete',
    giroScore: 93,
    timeToSellDays: 12,
    activeSupplyCount: 28,
    salesVolume30d: 64,
    suggestedBuyPriceMin: 105000,
    suggestedBuyPriceMax: 112000,
    avgMarketPrice: 119800,
    statusLabel: 'Alto Giro',
    statusCode: 'hot',
    fipeText: 'Tabela FIPE: R$ 119.800',
    verdict:
      'O Toyota Corolla XEi é uma das opções mais buscadas do segmento premium local com baixíssimo tempo de pátio.',
    trendChartData: [50, 54, 58, 61, 64],
  },
  {
    vehicleModelId: '7',
    rank: 7,
    brand: 'Jeep',
    model: 'Compass 1.3 T270 Longitude',
    version: '1.3 Turbo Flex',
    modelYear: 2022,
    category: 'SUV Médio',
    regionDDD: 'alto-tiete',
    giroScore: 86,
    timeToSellDays: 19,
    activeSupplyCount: 39,
    salesVolume30d: 48,
    suggestedBuyPriceMin: 124000,
    suggestedBuyPriceMax: 131000,
    avgMarketPrice: 138500,
    statusLabel: 'Alto Giro',
    statusCode: 'hot',
    fipeText: 'Tabela FIPE: R$ 138.500',
    verdict:
      'O Jeep Compass T270 apresenta demanda aquecida na categoria SUV na região. Liquidez consistente com boa margem.',
    trendChartData: [32, 38, 41, 44, 48],
  },
  {
    vehicleModelId: '8',
    rank: 8,
    brand: 'Honda',
    model: 'Civic 2.0 EXL Flex',
    version: '2.0 EXL CVT',
    modelYear: 2020,
    category: 'Sedã Médio',
    regionDDD: 'alto-tiete',
    giroScore: 58,
    timeToSellDays: 29,
    activeSupplyCount: 61,
    salesVolume30d: 31,
    suggestedBuyPriceMin: 98000,
    suggestedBuyPriceMax: 104000,
    avgMarketPrice: 112000,
    statusLabel: 'Baixo Giro',
    statusCode: 'cold',
    fipeText: 'Tabela FIPE: R$ 112.000',
    verdict:
      'O Honda Civic EXL 2020 possui público cativo, porém a concorrência de seminovos da mesma faixa desvaloriza o tempo de permanência no pátio.',
    trendChartData: [45, 41, 38, 35, 31],
  },
];

export const Dashboard: React.FC<DashboardProps> = ({
  selectedRegion,
  selectedMaxPrice,
  selectedRecommendationFromSearch,
}) => {
  const [items, setItems] = useState<BuyListRecommendation[]>(USE_MOCK_DATA ? MOCK_CARS : []);
  const [selectedItem, setSelectedItem] = useState<BuyListRecommendation | null>(
    USE_MOCK_DATA ? MOCK_CARS[0] : null
  );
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
          setItems(USE_MOCK_DATA ? MOCK_CARS : []);
          setSelectedItem(USE_MOCK_DATA ? MOCK_CARS[0] : null);
        }
      } catch (err) {
        console.warn('API backend em standby.', err);
        setItems(USE_MOCK_DATA ? MOCK_CARS : []);
        setSelectedItem(USE_MOCK_DATA ? MOCK_CARS[0] : null);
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
        selectedItem={selectedItem || MOCK_CARS[0]}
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
