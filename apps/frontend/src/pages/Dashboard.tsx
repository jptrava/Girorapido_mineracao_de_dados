import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { PeriodType, RankingItem, RankingResponse, RankingFilters } from '../types';
import { PERIOD_LABELS, DEFAULT_RANKING_FILTERS } from '../types';
import type { QuadrantFilter } from '../utils/matrixUtils';
import { getDemoRanking, filterDemoRanking } from '../utils/mockData';
import { getRanking, getCities } from '../services/api';
import Header from '../components/Header';
import RegionFilter from '../components/RegionFilter';
import PeriodFilter from '../components/PeriodFilter';
import RankingTable from '../components/RankingTable';
import LoadingSkeleton from '../components/LoadingSkeleton';
import DetailModal from '../components/DetailCard';
import DashboardKpiBar from '../components/DashboardKpiBar';
import OpportunityMatrix from '../components/OpportunityMatrix';
import BackgroundAtmosphere from '../components/BackgroundAtmosphere';

export default function Dashboard() {
  const [region, setRegion] = useState('SP');
  const [city, setCity] = useState('');
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [period, setPeriod] = useState<PeriodType>('CURRENT');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RankingItem[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const isFirstFetch = useRef(true);

  // Estados sincronizados entre gráfico e lista
  const [hoveredModel, setHoveredModel] = useState<string | null>(null);
  const [activeQuadrant, setActiveQuadrant] = useState<QuadrantFilter>('all');

  // Filtros de ranking consolidados (giro, preço, ofertas, busca, ordenação)
  const [filters, setFilters] = useState<RankingFilters>(DEFAULT_RANKING_FILTERS);

  // Carrega cidades da região selecionada
  useEffect(() => {
    let isCurrent = true;
    getCities(region)
      .then((cities) => {
        if (isCurrent) {
          setAvailableCities(cities || []);
        }
      })
      .catch(() => {
        if (isCurrent) {
          setAvailableCities([]);
        }
      });
    return () => {
      isCurrent = false;
    };
  }, [region]);

  const fetchRanking = useCallback(async () => {
    if (isFirstFetch.current) {
      setInitialLoading(true);
    } else {
      setIsRefreshing(true);
    }
    setError('');

    try {
      const data: RankingResponse = await getRanking(
        region,
        period,
        page,
        20,
        filters,
        city || undefined
      );
      setItems(data.content);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch {
      if (import.meta.env.DEV) {
        // Micro-delay suave para transição perceptível e fluida no ambiente de desenvolvimento
        await new Promise((resolve) => setTimeout(resolve, 180));
        const demoData = getDemoRanking(period, region);
        const filtered = filterDemoRanking(demoData, filters);
        setItems(filtered);
        setTotalPages(1);
        setTotalElements(filtered.length);
      } else {
        setError('Erro ao carregar o ranking. Verifique a conexão com a API.');
        setItems([]);
      }
    } finally {
      setInitialLoading(false);
      setIsRefreshing(false);
      isFirstFetch.current = false;
    }
  }, [region, city, period, page, filters]);

  useEffect(() => {
    void fetchRanking();
  }, [fetchRanking]);

  const handleRegionChange = (newRegion: string) => {
    setRegion(newRegion);
    setCity('');
    setPage(0);
    setFilters(DEFAULT_RANKING_FILTERS);
  };

  const handleCityChange = (newCity: string) => {
    setCity(newCity);
    setPage(0);
  };

  const handlePeriodChange = (newPeriod: PeriodType) => {
    setPeriod(newPeriod);
    setPage(0);
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
  };

  const handleFiltersChange = (newFilters: RankingFilters) => {
    setFilters(newFilters);
    // page é resetado pelo próprio RankingTable quando muda um filtro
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
              {city && ` · ${city}`}
              {!initialLoading && totalElements > 0 && ` · ${PERIOD_LABELS[period]} · ${totalElements} veículos monitorados`}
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

        {/* Resumo de KPIs Regionais */}
        {!initialLoading && (
          <DashboardKpiBar items={items} totalElements={totalElements} region={region} />
        )}

        <div className="dashboard__filters">
          <div className="filter-bar">
            <RegionFilter value={region} onChange={handleRegionChange} />
            {availableCities.length > 0 && (
              <div className="region-filter-wrapper">
                <select
                  id="city-filter"
                  className="form-select region-select"
                  value={city}
                  onChange={(e) => handleCityChange(e.target.value)}
                  aria-label="Selecionar Cidade"
                >
                  <option value="">Todas as Cidades</option>
                  {availableCities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <span className="region-badge-pill">{city || 'Todas'}</span>
              </div>
            )}
            <PeriodFilter value={period} onChange={handlePeriodChange} />
          </div>

          {isRefreshing && (
            <div className="dashboard__refresh-indicator" aria-live="polite">
              <span className="dashboard__refresh-dot" />
              <span>Atualizando {PERIOD_LABELS[period]}...</span>
            </div>
          )}
        </div>

        <div className={`dashboard__content ${isRefreshing ? 'dashboard__content--refreshing' : ''}`}>
          {error && (
            <div className="login-form__error" style={{ marginBottom: 16 }}>
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}

          {initialLoading ? (
            <LoadingSkeleton />
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={`${period}-${region}`}
                className="dashboard__analytics-grid"
                initial={{ opacity: 0.45, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.45, y: -4 }}
                transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
              >
                <OpportunityMatrix
                  items={items}
                  region={region}
                  onSelectModel={(model) => setSelectedModel(model)}
                  activeFilter={activeQuadrant}
                  onFilterChange={setActiveQuadrant}
                  hoveredModel={hoveredModel}
                  onHoverModel={setHoveredModel}
                  searchQuery={filters.search}
                />
                <RankingTable
                  items={items}
                  onSelectModel={(model) => setSelectedModel(model)}
                  hoveredModel={hoveredModel}
                  onHoverModel={setHoveredModel}
                  activeFilter={activeQuadrant}
                  onClearFilter={() => setActiveQuadrant('all')}
                  filters={filters}
                  onFiltersChange={handleFiltersChange}
                  page={page}
                  totalPages={totalPages}
                  onPageChange={handlePageChange}
                  totalElements={totalElements}
                  currentPeriod={period}
                />
              </motion.div>
            </AnimatePresence>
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

