import React, { useEffect, useState } from 'react';
import { KPICards } from '../components/KPICards';
import { BuyListTable } from '../components/BuyListTable';
import { LiquidityChart } from '../components/LiquidityChart';
import { getBuyListRecommendations } from '../services/api';
import type { BuyListRecommendation } from '../types';

interface DashboardProps {
  selectedRegion: string;
}

// Dados mockados de demonstração inicial quando a API estiver offline
const MOCK_BUYLIST: BuyListRecommendation[] = [
  {
    vehicleModelId: '1',
    brand: 'Chevrolet',
    model: 'Onix',
    version: '1.0 Turbo LT Flex',
    modelYear: 2022,
    category: 'Hatch Compacto',
    regionDDD: '11',
    giroScore: 94.5,
    timeToSellDays: 14,
    activeSupplyCount: 38,
    salesVolume30d: 62,
    suggestedBuyPriceMin: 62000,
    suggestedBuyPriceMax: 65500,
    avgMarketPrice: 71000,
  },
  {
    vehicleModelId: '2',
    brand: 'Hyundai',
    model: 'HB20',
    version: '1.0 Comfort Flex',
    modelYear: 2021,
    category: 'Hatch Compacto',
    regionDDD: '11',
    giroScore: 91.2,
    timeToSellDays: 16,
    activeSupplyCount: 42,
    salesVolume30d: 55,
    suggestedBuyPriceMin: 58000,
    suggestedBuyPriceMax: 61000,
    avgMarketPrice: 66500,
  },
  {
    vehicleModelId: '3',
    brand: 'Volkswagen',
    model: 'Polo',
    version: '1.0 TSI Highline',
    modelYear: 2023,
    category: 'Hatch Premium',
    regionDDD: '11',
    giroScore: 88.7,
    timeToSellDays: 18,
    activeSupplyCount: 29,
    salesVolume30d: 41,
    suggestedBuyPriceMin: 78000,
    suggestedBuyPriceMax: 82500,
    avgMarketPrice: 89900,
  },
  {
    vehicleModelId: '4',
    brand: 'Fiat',
    model: 'Strada',
    version: '1.3 Endurance Cabine Plus',
    modelYear: 2022,
    category: 'Picape Compacta',
    regionDDD: '11',
    giroScore: 86.4,
    timeToSellDays: 19,
    activeSupplyCount: 25,
    salesVolume30d: 38,
    suggestedBuyPriceMin: 71000,
    suggestedBuyPriceMax: 74500,
    avgMarketPrice: 81200,
  },
  {
    vehicleModelId: '5',
    brand: 'Toyota',
    model: 'Corolla',
    version: '2.0 XEi Flex Direct',
    modelYear: 2020,
    category: 'Sedã Médio',
    regionDDD: '11',
    giroScore: 83.1,
    timeToSellDays: 22,
    activeSupplyCount: 31,
    salesVolume30d: 34,
    suggestedBuyPriceMin: 98000,
    suggestedBuyPriceMax: 104000,
    avgMarketPrice: 114500,
  },
  {
    vehicleModelId: '6',
    brand: 'Jeep',
    model: 'Compass',
    version: '1.3 T270 Longitude',
    modelYear: 2022,
    category: 'SUV Médio',
    regionDDD: '11',
    giroScore: 79.8,
    timeToSellDays: 26,
    activeSupplyCount: 45,
    salesVolume30d: 29,
    suggestedBuyPriceMin: 122000,
    suggestedBuyPriceMax: 129000,
    avgMarketPrice: 139800,
  },
];

export const Dashboard: React.FC<DashboardProps> = ({ selectedRegion }) => {
  const [items, setItems] = useState<BuyListRecommendation[]>(MOCK_BUYLIST);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const data = await getBuyListRecommendations(selectedRegion);
        if (data && data.length > 0) {
          setItems(data);
        } else {
          setItems(MOCK_BUYLIST);
        }
      } catch (err) {
        console.warn('API backend desconectada. Exibindo dados de demonstração.', err);
        setItems(MOCK_BUYLIST);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [selectedRegion]);

  const highGiroCount = items.filter((i) => i.giroScore >= 80).length;
  const avgDaysToSell = Math.round(
    items.reduce((acc, curr) => acc + curr.timeToSellDays, 0) / (items.length || 1)
  );
  const activeListingsCount = items.reduce((acc, curr) => acc + curr.activeSupplyCount, 0);
  const sales30dCount = items.reduce((acc, curr) => acc + curr.salesVolume30d, 0);

  return (
    <div style={{ flex: 1, padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {loading && (
        <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)', fontWeight: 600 }}>
          Carregando recomendações para o DDD {selectedRegion}...
        </div>
      )}
      <KPICards
        highGiroCount={highGiroCount}
        avgDaysToSell={avgDaysToSell}
        activeListingsCount={activeListingsCount}
        sales30dCount={sales30dCount}
      />

      <LiquidityChart items={items} />

      <BuyListTable
        items={items}
        onSelectModel={(model) => {
          alert(`Detalhes do modelo selecionado: ${model.brand} ${model.model} (${model.version})\nGiroScore: ${model.giroScore}`);
        }}
      />
    </div>
  );
};
