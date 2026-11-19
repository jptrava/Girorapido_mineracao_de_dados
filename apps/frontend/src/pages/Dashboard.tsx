import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
import { useOpportunitiesAccess } from '../services/access';
import { getRanking, getRankingOverview, getCities, getBrands, getOpportunityModels } from '../services/api';
import { rowKey } from '../utils/matrixUtils';
import { initialRegion, saveRegionPreference } from '../utils/regionPreference';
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
/** Valor de `periodo` na URL para a janela de 7 dias; sem o parâmetro, 30 dias. */
const WEEK_PARAM = '7';

export default function Dashboard() {
  const navigate = useNavigate();
  // UF, período e modelo aberto ficam na URL: sobrevivem ao F5 e o voltar do navegador fecha o detalhe.
  const [params, setParams] = useSearchParams();
  const [initial] = useState(() => initialRegion(params.get('uf')));
  const [region, setRegion] = useState(initial.region);
  const [availableCities, setAvailableCities] = useState<string[]>([]);
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [period, setPeriod] = useState<PeriodType>(
    params.get('periodo') === WEEK_PARAM ? 'LAST_7_DAYS' : 'LAST_30_DAYS'
  );
  // "Por ano" (modelo + ano) ou "Por modelo" (todos os anos): tabela, matriz e KPIs seguem o mesmo nível.
  const [level, setLevel] = useState<RankingLevel>('year');
  const [page, setPage] = useState(0);
  const [items, setItems] = useState<RankingItem[]>([]);
  // KPIs e matriz da região inteira (todas as páginas), calculados no backend.
  const [overview, setOverview] = useState<RankingOverview | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  // Anúncios de particular por rowKey() (só modelo + ano do top 30 tem).
  const [opportunityCounts, setOpportunityCounts] = useState<Record<string, number>>({});
  const access = useOpportunitiesAccess();
  const opportunitiesAccess = access === true;
  const isFirstFetch = useRef(true);
  // Id da requisição mais recente: respostas de requisições anteriores são descartadas.
  const latestRequest = useRef(0);

  // Estados sincronizados entre gráfico e lista (rowKey da linha)
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [activeQuadrant, setActiveQuadrant] = useState<QuadrantFilter>('all');

  // A lista abre sozinha; o gráfico (radar) só aparece ao lado quando o lojista pede.
  const [showChart, setShowChart] = useState(false);

  // Filtros de ranking consolidados (cidade, marca, preço, giro, ano, ofertas, busca, ordenação)
  const [filters, setFilters] = useState<RankingFilters>({ ...DEFAULT_RANKING_FILTERS, city: initial.city });

  // Busca e campos de faixa mudam a cada tecla: a requisição usa os filtros estabilizados.
  const [debouncedFilters, setDebouncedFilters] = useState<RankingFilters>(filters);

  const modelParam = params.get('modelo');
  const yearParam = Number(params.get('ano')) || 0;
  const selectedRow = useMemo<RankingRowKey | null>(
    () => (modelParam ? { normalizedModel: modelParam, vehicleYear: yearParam } : null),
    [modelParam, yearParam]
  );

  /** Troca parâmetros da URL preservando os demais; valor vazio remove o parâmetro. */
  const updateParams = (change: Record<string, string>, replace = true) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      Object.entries(change).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
      return next;
    }, { replace });
  };

  const openRow = (row: RankingRowKey) =>
    updateParams({ modelo: row.normalizedModel, ano: String(row.vehicleYear) }, false);
  const closeRow = () => updateParams({ modelo: '', ano: '' }, false);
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
        if (!isCurrent) return;
        const list = (cities || []).sort((a, b) => a.localeCompare(b, 'pt-BR'));
        setAvailableCities(list);
        // Cidade vinda de Oportunidades pode não existir no ranking: volta para a UF inteira.
        setFilters((prev) => (prev.city && !list.includes(prev.city) ? { ...prev, city: '' } : prev));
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

  // Contagem de oportunidades só para quem tem acesso (plano Ultimate); no Padrão a rota responderia 403.
  useEffect(() => {
    if (!opportunitiesAccess) return;
    let isCurrent = true;
    getOpportunityModels(region)
      .then((models) => {
        if (isCurrent) {
          setOpportunityCounts(Object.fromEntries(models.map((m) => [rowKey(m), m.opportunityCount])));
        }
      })
      // Sem a contagem a lista só perde o atalho; nada é inventado.
      .catch(() => { if (isCurrent) setOpportunityCounts({}); });
    return () => {
      isCurrent = false;
    };
  }, [region, opportunitiesAccess]);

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
    } catch {
      if (isStale()) return;
      // Sem fallback para dados de demonstração: o lojista nunca deve ver números inventados.
      setError('Erro ao carregar o ranking. Verifique a conexão com a API.');
      setItems([]);
      setTotalPages(0);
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
    setOpportunityCounts({});
    updateParams({ uf: newRegion });
    saveRegionPreference(newRegion, '');
  };

  const handleCityChange = (city: string) => {
    setFilters((prev) => ({ ...prev, city }));
    setPage(0);
    saveRegionPreference(region, city);
  };

  const handlePeriodChange = (newPeriod: PeriodType) => {
    setPeriod(newPeriod);
    setPage(0);
    updateParams({ periodo: newPeriod === 'LAST_7_DAYS' ? WEEK_PARAM : '' });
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
    // "Limpar filtros" e a pílula da cidade também mudam a cidade lembrada.
    if (newFilters.city !== filters.city) saveRegionPreference(region, newFilters.city);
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
          <h1 className="dashboard__title">Carros que vendem mais rápido</h1>
        </div>

        {/* Resumo de KPIs Regionais */}
        {!initialLoading && (
          <DashboardKpiBar overview={overview} />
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
                className={`dashboard__analytics-grid ${showChart ? '' : 'dashboard__analytics-grid--single'}`}
                initial={{ opacity: 0.45, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.45, y: -4 }}
                transition={{ duration: 0.22, ease: [0.25, 1, 0.5, 1] }}
                layout
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  {showChart && (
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
                        onSelectRow={openRow}
                        activeFilter={activeQuadrant}
                        onFilterChange={setActiveQuadrant}
                        hoveredKey={hoveredKey}
                        onHoverKey={setHoveredKey}
                        searchQuery={filters.search}
                      />
                    </motion.div>
                  )}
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
                      onSelectRow={openRow}
                      hoveredKey={hoveredKey}
                      onHoverKey={setHoveredKey}
                      activeFilter={activeQuadrant}
                      onClearFilter={() => setActiveQuadrant('all')}
                      filters={filters}
                      onFiltersChange={handleFiltersChange}
                      page={page}
                      totalPages={totalPages}
                      onPageChange={handlePageChange}
                      brands={availableBrands}
                      yearFilterDisabled={level === 'model'}
                      opportunityCounts={opportunityCounts}
                      onOpenOpportunities={(row) =>
                        navigate(`/oportunidades?${new URLSearchParams({
                          uf: region,
                          modelo: row.normalizedModel,
                          ano: String(row.vehicleYear),
                        })}`)
                      }
                      isExpanded={!showChart}
                      onToggleExpand={() => setShowChart((prev) => !prev)}
                    />
                  </motion.div>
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
            onClose={closeRow}
            showOpportunities={opportunitiesAccess}
            opportunitiesLocked={access === false}
          />
        )}
      </AnimatePresence>
    </>
  );
}

