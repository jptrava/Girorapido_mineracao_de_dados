import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { PeriodType, RankingItem, RankingResponse } from '../types';
import { getRanking } from '../services/api';
import Header from '../components/Header';
import RegionFilter from '../components/RegionFilter';
import PeriodFilter from '../components/PeriodFilter';
import RankingTable from '../components/RankingTable';
import Pagination from '../components/Pagination';
import LoadingSkeleton from '../components/LoadingSkeleton';
import DetailModal from '../components/DetailCard';
import DashboardKpiBar from '../components/DashboardKpiBar';
import OpportunityMatrix from '../components/OpportunityMatrix';
import BackgroundAtmosphere from '../components/BackgroundAtmosphere';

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
      <BackgroundAtmosphere />
      <Header />

      <motion.main
        className="dashboard"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="dashboard__header-row">
          <div>
            <h1 className="dashboard__title">Giro de Pátio no Mercado</h1>
            <p className="dashboard__subtitle">
              Modelos mais rápidos de venda na região de <strong>{region}</strong>
              {!loading && totalElements > 0 && ` · ${totalElements} veículos monitorados`}
            </p>
          </div>

          <div className="dealer-legend">
            <div className="dealer-legend__item" title="Veículos com alta saída do pátio">
              <span className="dealer-legend__pill dealer-legend__pill--fast">Até 15 dias</span>
              <span className="dealer-legend__desc">Alta liquidez</span>
            </div>
            <div className="dealer-legend__item" title="Prazo padrão de venda de estoque">
              <span className="dealer-legend__pill dealer-legend__pill--normal">16 a 30 dias</span>
              <span className="dealer-legend__desc">Giro regular</span>
            </div>
            <div className="dealer-legend__item" title="Atenção para capital travado em estoque">
              <span className="dealer-legend__pill dealer-legend__pill--slow">&gt; 30 dias</span>
              <span className="dealer-legend__desc">Giro lento</span>
            </div>
          </div>
        </div>

        {/* Real-time regional KPI Summary Bar */}
        {!loading && items.length > 0 && (
          <DashboardKpiBar items={items} totalElements={totalElements} region={region} />
        )}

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
              {items.length > 0 && (
                <OpportunityMatrix
                  items={items}
                  region={region}
                  onSelectModel={(model) => setSelectedModel(model)}
                />
              )}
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
      </motion.main>

      <AnimatePresence>
        {selectedModel && (
          <DetailModal
            region={region}
            model={selectedModel}
            onClose={() => setSelectedModel(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
