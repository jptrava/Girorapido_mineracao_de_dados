import { useState, useEffect, useCallback } from 'react';
import type { PeriodType, RankingItem, RankingResponse } from '../types';
import { getRanking } from '../services/api';
import Header from '../components/Header';
import RegionFilter from '../components/RegionFilter';
import PeriodFilter from '../components/PeriodFilter';
import RankingTable from '../components/RankingTable';
import Pagination from '../components/Pagination';
import LoadingSkeleton from '../components/LoadingSkeleton';
import DetailModal from '../components/DetailCard';

export default function Dashboard() {
  const [region, setRegion] = useState('SP');
  const [period, setPeriod] = useState<PeriodType>('CURRENT');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RankingItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedModel, setSelectedModel] = useState<string | null>(null);

  const fetchRanking = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data: RankingResponse = await getRanking(region, period, page, 20);
      setItems(data.content);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch {
      setError('Erro ao carregar o ranking. Verifique a conexão com a API.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [region, period, page]);

  useEffect(() => {
    void fetchRanking();
  }, [fetchRanking]);

  const handleRegionChange = (newRegion: string) => {
    setRegion(newRegion);
    setPage(0);
  };

  const handlePeriodChange = (newPeriod: PeriodType) => {
    setPeriod(newPeriod);
    setPage(0);
  };

  return (
    <>
      <Header />

      <main className="dashboard">
        <h1 className="dashboard__title">Ranking de Giro</h1>
        <p className="dashboard__subtitle">
          Veículos ordenados por velocidade de venda na região selecionada
          {!loading && totalElements > 0 && ` · ${totalElements} modelos`}
        </p>

        <div className="dashboard__filters">
          <div className="filter-bar">
            <RegionFilter value={region} onChange={handleRegionChange} />
            <PeriodFilter value={period} onChange={handlePeriodChange} />
          </div>
        </div>

        <div className="dashboard__content">
          {error && (
            <div className="login-form__error" style={{ marginBottom: 16 }}>
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <LoadingSkeleton />
          ) : (
            <>
              <RankingTable
                items={items}
                onSelectModel={(model) => setSelectedModel(model)}
              />
              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      </main>

      {selectedModel && (
        <DetailModal
          region={region}
          model={selectedModel}
          onClose={() => setSelectedModel(null)}
        />
      )}
    </>
  );
}
