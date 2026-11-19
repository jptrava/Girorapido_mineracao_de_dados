import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'motion/react';
import type { OpportunityFilters, OpportunityModel, OpportunityResponse, RankingRowKey } from '../types';
import { getOpportunities, getOpportunityBrands, getOpportunityCities, getOpportunityModels } from '../services/api';
import Header from '../components/Header';
import BackgroundAtmosphere from '../components/BackgroundAtmosphere';
import RegionFilter from '../components/RegionFilter';
import CustomSelect from '../components/CustomSelect';
import OpportunityCard from '../components/OpportunityCard';
import OpportunityModelList from '../components/OpportunityModelList';
import Pagination from '../components/Pagination';
import DetailModal from '../components/DetailCard';
import { initialRegion, saveRegionPreference } from '../utils/regionPreference';

const ALL_PAGE_SIZE = 20;
/** A busca semanal traz até 50 anúncios por modelo. */
const MODEL_PAGE_SIZE = 50;
const SEARCH_DEBOUNCE_MS = 300;
const EMPTY_FILTERS: OpportunityFilters = { city: '', brand: '', search: '' };

const normalize = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Aplica marca e busca à coluna do top 30; modelos sem oferta ficam no fim. */
function visibleModels(models: OpportunityModel[], { brand, search }: OpportunityFilters): OpportunityModel[] {
  const term = normalize(search);
  return models
    .filter((m) => !brand || m.normalizedModel.startsWith(`${brand} `))
    .filter((m) => {
      const name = normalize(m.normalizedModel);
      return !term || `${name} ${m.vehicleYear}`.includes(term) || `${m.vehicleYear} ${name}`.includes(term);
    })
    .sort((a, b) => Number(a.opportunityCount === 0) - Number(b.opportunityCount === 0) || a.rank - b.rank);
}

export default function Oportunidades() {
  const [params, setParams] = useSearchParams();
  const [initial] = useState(() => initialRegion(params.get('uf')));
  const [region, setRegion] = useState(initial.region);
  const [filters, setFilters] = useState<OpportunityFilters>({ ...EMPTY_FILTERS, city: initial.city });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [cities, setCities] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [models, setModels] = useState<OpportunityModel[] | null>(null);
  const [result, setResult] = useState<OpportunityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modalRow, setModalRow] = useState<RankingRowKey | null>(null);
  // Id da requisição mais recente: respostas de requisições anteriores são descartadas.
  const latestRequest = useRef(0);
  const layoutRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  /** Volta ao início da lista: no desktop ela rola no próprio painel; no celular, com a página. */
  const scrollToList = () => {
    listRef.current?.scrollTo?.({ top: 0 });
    const top = layoutRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - 8, behavior: 'smooth' });
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === search ? prev : { ...prev, search }));
      setPage((prev) => (filters.search === search ? prev : 0));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, filters.search]);

  useEffect(() => {
    let isCurrent = true;
    getOpportunityCities(region)
      .then((data) => {
        if (!isCurrent) return;
        setCities(data);
        // Cidade vinda do Ranking pode não ter anúncio de particular: volta para a UF inteira.
        setFilters((prev) => (prev.city && !data.includes(prev.city) ? { ...prev, city: '' } : prev));
      })
      .catch(() => { if (isCurrent) setCities([]); });
    getOpportunityBrands(region)
      .then((data) => { if (isCurrent) setBrands(data); })
      .catch(() => { if (isCurrent) setBrands([]); });
    return () => {
      isCurrent = false;
    };
  }, [region]);

  useEffect(() => {
    let isCurrent = true;
    getOpportunityModels(region, filters.city)
      .then((data) => { if (isCurrent) setModels(data); })
      .catch(() => { if (isCurrent) setModels([]); });
    return () => {
      isCurrent = false;
    };
  }, [region, filters.city]);

  const visible = useMemo(() => (models ? visibleModels(models, filters) : []), [models, filters]);

  // undefined = top 30 ainda carregando; null = "Todos os modelos", que é a abertura sem modelo na URL.
  const selected = useMemo<OpportunityModel | null | undefined>(() => {
    if (models === null) return undefined;
    const modelParam = params.get('modelo');
    const year = Number(params.get('ano'));
    return visible.find((m) => m.normalizedModel === modelParam && m.vehicleYear === year) ?? null;
  }, [models, params, visible]);

  const selectedModel = selected?.normalizedModel ?? null;
  const selectedYear = selected?.vehicleYear ?? null;

  useEffect(() => {
    if (selected === undefined) return;
    const requestId = ++latestRequest.current;
    const isStale = () => requestId !== latestRequest.current;
    const target = selectedModel !== null && selectedYear !== null
      ? { normalizedModel: selectedModel, vehicleYear: selectedYear }
      : undefined;

    setLoading(true);
    setError('');
    getOpportunities(region, page, target ? MODEL_PAGE_SIZE : ALL_PAGE_SIZE, filters, target)
      .then((data) => {
        if (!isStale()) setResult(data);
      })
      .catch(() => {
        if (isStale()) return;
        // Sem fallback: o lojista nunca deve ver oportunidades inventadas.
        setError('Erro ao carregar as oportunidades. Verifique a conexão com a API.');
        setResult(null);
      })
      .finally(() => {
        if (!isStale()) setLoading(false);
      });
    // `selected` entra só para esperar o top 30; a identidade do modelo vem de selectedModel/selectedYear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, page, filters, selected === undefined, selectedModel, selectedYear]);

  const handleRegionChange = (newRegion: string) => {
    setRegion(newRegion);
    setFilters(EMPTY_FILTERS);
    setSearch('');
    setPage(0);
    setModels(null);
    setParams({ uf: newRegion });
    saveRegionPreference(newRegion, '');
  };

  const updateFilter = (change: Partial<OpportunityFilters>) => {
    setFilters((prev) => ({ ...prev, ...change }));
    setPage(0);
  };

  const handleSelect = (model: OpportunityModel | null) => {
    setPage(0);
    setParams(
      model
        ? { uf: region, modelo: model.normalizedModel, ano: String(model.vehicleYear) }
        : { uf: region }
    );
    scrollToList();
  };

  const handlePageChange = (newPage: number) => {
    setPage(newPage);
    scrollToList();
  };

  const items = result?.content ?? [];

  const emptyMessage = () => {
    if (error) return null;
    if (loading && !result) return 'Carregando oportunidades...';
    if (result && !result.covered) return `Ainda não coletamos anúncios de particular em ${region}.`;
    if (result && items.length === 0) {
      return selected ? 'Nenhum anúncio deste modelo agora.' : 'Nenhuma oportunidade para estes filtros agora.';
    }
    return null;
  };
  const message = emptyMessage();

  return (
    <>
      <BackgroundAtmosphere />
      <Header />

      <main className="dashboard dashboard--wide">
        <div className="dashboard__header-row opportunity-header">
          <h1 className="dashboard__title">Oportunidades de compra</h1>

          <div className="filter-bar opportunity-filters">
            <RegionFilter value={region} onChange={handleRegionChange} />
            <CustomSelect
              value={filters.city}
              options={cities.map((c) => ({ value: c, label: c }))}
              onChange={(city) => {
                updateFilter({ city });
                saveRegionPreference(region, city);
              }}
              allLabel={cities.length === 0 ? 'Sem cidades com dados' : 'Todas as cidades'}
              disabled={cities.length === 0}
              ariaLabel="Selecionar Cidade"
              searchable
            />
            <CustomSelect
              value={filters.brand}
              options={brands.map((b) => ({ value: b, label: b }))}
              onChange={(brand) => updateFilter({ brand })}
              allLabel={brands.length === 0 ? 'Sem marcas com dados' : 'Todas as marcas'}
              disabled={brands.length === 0}
              ariaLabel="Selecionar Marca"
              searchable
            />
            <div className="filter-toolbar__search">
              <input
                type="text"
                className="filter-toolbar__search-input opportunity-list__search"
                placeholder="Buscar modelo ou ano..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Buscar modelo ou ano"
              />
            </div>
          </div>
        </div>

        <div ref={layoutRef} className={`opportunity-layout ${visible.length === 0 ? 'opportunity-layout--single' : ''}`}>
          {visible.length > 0 && (
            <OpportunityModelList models={visible} selected={selected ?? null} onSelect={handleSelect} />
          )}

          <div ref={listRef} className={`dashboard__content ${loading && result ? 'dashboard__content--refreshing' : ''}`}>
            {selected && (
              <div className="opportunity-selected">
                <div>
                  <h2 className="opportunity-selected__title">{selected.normalizedModel} {selected.vehicleYear}</h2>
                  <p className="opportunity-selected__meta">
                    #{selected.rank}
                    {selected.medianDaysOnLot !== null && ` · vende em ~${Math.round(selected.medianDaysOnLot)} dias`}
                    {result && ` · ${result.totalElements} ${result.totalElements === 1 ? 'anúncio' : 'anúncios'}`}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm opportunity-selected__action"
                  onClick={() => setModalRow({ normalizedModel: selected.normalizedModel, vehicleYear: selected.vehicleYear })}
                >
                  Ver mercado
                </button>
              </div>
            )}

            {error && (
              <div className="login-form__error">
                <span>⚠</span>
                <span>{error}</span>
              </div>
            )}

            {message && (
              <div className="empty-state">
                <p className="empty-state__text">{message}</p>
              </div>
            )}

            {items.length > 0 && (
              <div className="opportunity-list">
                {items.map((item) => (
                  <OpportunityCard
                    key={item.externalId}
                    item={item}
                    onSelect={
                      selected === null
                        ? (row) => {
                            const model = visible.find(
                              (m) => m.normalizedModel === row.normalizedModel && m.vehicleYear === row.vehicleYear
                            );
                            if (model) handleSelect(model);
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            )}

            <Pagination page={page} totalPages={result?.totalPages ?? 0} onPageChange={handlePageChange} />
          </div>
        </div>
      </main>

      <AnimatePresence>
        {modalRow && (
          // O giro mostrado é o da UF inteira: o modal abre no mesmo recorte, sem a cidade do filtro.
          <DetailModal
            region={region}
            city=""
            period="LAST_30_DAYS"
            row={modalRow}
            onClose={() => setModalRow(null)}
          />
        )}
      </AnimatePresence>
    </>
  );
}
