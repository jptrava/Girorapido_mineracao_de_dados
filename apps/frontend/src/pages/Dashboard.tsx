import { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type {
  PeriodType,
  RankingItem,
  RankingLevel,
  RankingOverview,
  RankingResponse,
  RankingFilters,
  RankingRowKey,
} from '../types';
import { PERIOD_LABELS, LEVEL_LABELS, DEFAULT_RANKING_FILTERS } from '../types';
import type { QuadrantFilter } from '../utils/matrixUtils';
import { getRanking, getRankingOverview, getCities, getBrands } from '../services/api';
import Header from '../components/Header';
import RegionFilter from '../components/RegionFilter';
import PeriodFilter from '../components/PeriodFilter';
import SegmentedControl from '../components/SegmentedControl';
import CustomSelect from '../components/CustomSelect';
import RankingTable from '../components/RankingTable';
import LoadingSkeleton from '../components/LoadingSkeleton';
import DetailModal from '../components/DetailCard';
import DashboardKpiBar from '../components/DashboardKpiBar';
import OpportunityMatrix from '../components/OpportunityMatrix';
import BackgroundAtmosphere from '../components/BackgroundAtmosphere';

const FILTER_DEBOUNCE_MS = 300;

export default function Dashboard() {
  const [region, setRegion] = useState('SP');
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [period, setPeriod] = useState<PeriodType>('LAST_30_DAYS');
  // "Por ano" (modelo + ano) ou "Por modelo" (todos os anos): tabela, matriz e KPIs seguem o mesmo nível.
  const [level, setLevel] = useState<RankingLevel>('year');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RankingItem[]>([]);
  // KPIs e matriz da região inteira (todas as páginas), calculados no backend.
  const [overview, setOverview] = useState<RankingOverview | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [selectedRow, setSelectedRow] = useState<RankingRowKey | null>(null);
  const isFirstFetch = useRef(true);
  // Id da requisição mais recente: respostas de requisições anteriores são descartadas.
  const latestRequest = useRef(0);

  // Estados sincronizados entre gráfico e lista (rowKey da linha)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [activeQuadrant, setActiveQuadrant] = useState<QuadrantFilter>('all');

  // Visualização expandida no Dashboard ('split' = padrão lado a lado; 'matrix' = radar focado; 'table' = lista focada)
  const [expandedView, setExpandedView] = useState<'split' | 'matrix' | 'table'>('split');

  // Tecla Esc restaura a visão dividida se algum painel estiver maximizado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.fullscreenElement) {
          return;
        }
        if (selectedRow) {
          return;
        }
        if (expandedView !== 'split') {
          setExpandedView('split');
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expandedView, selectedRow]);

  // Filtros de ranking consolidados (cidade, marca, preço, giro, ano, ofertas, busca, ordenação)
  const [filters, setFilters] = useState<RankingFilters>(DEFAULT_RANKING_FILTERS);

  // Busca e campos de faixa mudam a cada tecla: a requisição usa os filtros estabilizados.
  const [debouncedFilters, setDebouncedFilters] = useState<RankingFilters>(DEFAULT_RANKING_FILTERS);
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedFilters(filters), FILTER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [filters]);

  // Carrega cidades e marcas da região selecionada
  useEffect(() => {
    let isCurrent = true;
    getBrands(region)
      .then((brands) => {
        if (isCurrent) setAvailableBrands(brands);
      })
      .catch(() => {
        if (isCurrent) setAvailableBrands([]);
      });
    getCities(region)
      .then((cities) => {
        if (isCurrent) {
          setAvailableCities((cities || []).sort((a, b) => a.localeCompare(b, 'pt-BR')));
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
    const requestId = ++latestRequest.current;
    const isStale = () => requestId !== latestRequest.current;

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
        debouncedFilters,
        level
      );
      if (isStale()) return;
      setItems(data.content);
      setTotalPages(data.totalPages);
      setTotalElements(data.totalElements);
    } catch {
      if (isStale()) return;
      // Sem fallback para dados de demonstração: o lojista nunca deve ver números inventados.
      setError('Erro ao carregar o ranking. Verifique a conexão com a API.');
      setItems([]);
      setTotalPages(0);
      setTotalElements(0);
    } finally {
      if (!isStale()) {
        setInitialLoading(false);
        setIsRefreshing(false);
        isFirstFetch.current = false;
      }
    }
  }, [region, period, page, debouncedFilters, level]);

  useEffect(() => {
    void fetchRanking();
  }, [fetchRanking]);

  useEffect(() => {
    let isCurrent = true;
    getRankingOverview(region, period, debouncedFilters, level)
      .then((data) => { if (isCurrent) setOverview(data); })
      .catch(() => { if (isCurrent) setOverview(null); });
    return () => {
      isCurrent = false;
    };
  }, [region, period, debouncedFilters, level]);

  const handleRegionChange = (newRegion: string) => {
    setRegion(newRegion);
    setPage(0);
    setFilters(DEFAULT_RANKING_FILTERS);
    setDebouncedFilters(DEFAULT_RANKING_FILTERS);
  };

  const handleCityChange = (city: string) => {
    setFilters((prev) => ({ ...prev, city }));
    setPage(0);
  };

  const handlePeriodChange = (newPeriod: PeriodType) => {
    setPeriod(newPeriod);
    setPage(0);
  };

  const handleLevelChange = (newLevel: RankingLevel) => {
    setLevel(newLevel);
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
              {filters.city && ` · ${filters.city}`}
              {!initialLoading && totalElements > 0 && ` · ${PERIOD_LABELS[period]} · ${totalElements} ${level === 'model' ? 'modelos' : 'modelos/ano'}`}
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
          <DashboardKpiBar overview={overview} region={filters.city || region} level={level} />
        )}

        <div className="dashboard__filters">
          <div className="filter-bar">
            <RegionFilter value={region} onChange={handleRegionChange} />
            <CustomSelect
              value={filters.city}
              options={availableCities.map((c) => ({ value: c, label: c }))}
              onChange={handleCityChange}
              allLabel={availableCities.length === 0 ? 'Sem cidades com dados' : 'Todas as cidades'}
              disabled={availableCities.length === 0}
              ariaLabel="Selecionar Cidade"
              searchable
              title={availableCities.length === 0 ? `Sem anúncios com cidade informada em ${region}` : undefined}
              icon={
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
                </svg>
              }
            />
            <PeriodFilter value={period} onChange={handlePeriodChange} />
            <SegmentedControl
              value={level}
              labels={LEVEL_LABELS}
              onChange={handleLevelChange}
              ariaLabel="Nível do ranking"
              pillId="activeLevelPill"
            />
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
                key={`${period}-${region}-${level}`}
                className={`dashboard__analytics-grid ${expandedView !== 'split' ? 'dashboard__analytics-grid--single' : ''}`}
                initial={{ opacity: 0.45, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.45, y: -4 }}
                transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
                layout
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  {(expandedView === 'split' || expandedView === 'matrix') && (
                    <motion.div
                      key="matrix-wrapper"
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      style={{ display: 'flex', flexDirection: 'column', width: '100%', minWidth: 0 }}
                    >
                      <OpportunityMatrix
                        points={overview?.matrix ?? []}
                        region={region}
                        onSelectRow={setSelectedRow}
                        activeFilter={activeQuadrant}
                        onFilterChange={setActiveQuadrant}
                        hoveredKey={hoveredKey}
                        onHoverKey={setHoveredKey}
                        searchQuery={filters.search}
                        isExpanded={expandedView === 'matrix'}
                        onToggleExpand={() =>
                          setExpandedView((prev) => (prev === 'matrix' ? 'split' : 'matrix'))
                        }
                      />
                    </motion.div>
                  )}
                  {(expandedView === 'split' || expandedView === 'table') && (
                    <motion.div
                      key="table-wrapper"
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.98 }}
                      transition={{ duration: 0.28, ease: [0.25, 1, 0.5, 1] }}
                      style={{ display: 'flex', flexDirection: 'column', width: '100%', minWidth: 0 }}
                    >
                      <RankingTable
                        items={items}
                        onSelectRow={setSelectedRow}
                        hoveredKey={hoveredKey}
                        onHoverKey={setHoveredKey}
                        activeFilter={activeQuadrant}
                        onClearFilter={() => setActiveQuadrant('all')}
                        filters={filters}
                        onFiltersChange={handleFiltersChange}
                        page={page}
                        totalPages={totalPages}
                        onPageChange={handlePageChange}
                        totalElements={totalElements}
                        currentPeriod={period}
                        brands={availableBrands}
                        yearFilterDisabled={level === 'model'}
                        isExpanded={expandedView === 'table'}
                        onToggleExpand={() =>
                          setExpandedView((prev) => (prev === 'table' ? 'split' : 'table'))
                        }
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </motion.main>

      <AnimatePresence>
        {selectedRow && (
          <DetailModal
            region={region}
            city={filters.city}
            period={period}
            row={selectedRow}
            onClose={() => setSelectedRow(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

