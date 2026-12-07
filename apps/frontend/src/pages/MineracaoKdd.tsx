import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Layers, Sparkles, SlidersHorizontal, CheckCircle2, Database, Filter, Cpu, BarChart3, GitBranch, Network } from 'lucide-react';
import Header from '../components/Header';
import BackgroundAtmosphere from '../components/BackgroundAtmosphere';
import DecisionTreeDiagram from '../components/DecisionTreeDiagram';
import {
  ElbowCurveChart,
  KMeansClusterChart,
  KnnSimilarityChart,
} from '../components/MiningScatterPlots';
import {
  getAprioriRules,
  getDecisionTree,
  getKMeansClusters,
  getKnnEvaluation,
  getMiningOptions,
  getSimilarVehicles,
  predictDecisionTree,
} from '../services/api';
import type {
  AprioriResponse,
  DecisionTreeResponse,
  KMeansResponse,
  KnnEvaluationResponse,
  MiningOptionsResponse,
  SimilarVehiclesResponse,
  SimilarityWeights,
  TreePredictResponse,
} from '../types';

type ActiveTab = 'knn' | 'kmeans' | 'apriori' | 'tree';

function formatBRL(v: number): string {
  return v.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
}

const DEFAULT_WEIGHTS: SimilarityWeights = {
  price: 1.0,
  year: 0.85,
  mileage: 0.7,
  giro: 0.45,
  transmission: 0.35,
  state: 0.2,
};

export default function MineracaoKdd() {
  const [params] = useSearchParams();
  const initialModel = params.get('modelo') || 'HONDA CIVIC';
  const initialYear = Number(params.get('ano')) || 2021;
  const initialUf = params.get('uf') || 'SP';

  const [tab, setTab] = useState<ActiveTab>('knn');
  const [options, setOptions] = useState<MiningOptionsResponse | null>(null);
  const [loadingOpts, setLoadingOpts] = useState(true);

  // Estado do buscador KNN
  const [selectedModel, setSelectedModel] = useState(initialModel);
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [selectedState, setSelectedState] = useState(initialUf);
  const [price, setPrice] = useState(115000);
  const [mileage, setMileage] = useState(45000);
  const [transmission, setTransmission] = useState('AUTOMATICO');
  const [kNeighbors, setKNeighbors] = useState(8);
  const [mode, setMode] = useState<'all' | 'alternatives'>('all');
  const [stateFilter, setStateFilter] = useState('');
  const [diverseModels, setDiverseModels] = useState(true);
  const [clusterFilter, setClusterFilter] = useState<number | null>(null);
  const [weights, setWeights] = useState<SimilarityWeights>(DEFAULT_WEIGHTS);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const [knnResult, setKnnResult] = useState<SimilarVehiclesResponse | null>(null);
  const [loadingKnn, setLoadingKnn] = useState(false);

  // Estado do K-Means & Avaliação
  const [kmeansK, setKmeansK] = useState(4);
  const [kmeansState, setKmeansState] = useState('ALL');
  const [kmeansStatus, setKmeansStatus] = useState('ALL');
  const [kmeansXAxis, setKmeansXAxis] = useState<'daysOnLot' | 'mileage'>('daysOnLot');
  const [activeClusterId, setActiveClusterId] = useState<number | null>(null);
  const [kmeansResult, setKmeansResult] = useState<KMeansResponse | null>(null);
  const [evalResult, setEvalResult] = useState<KnnEvaluationResponse | null>(null);
  const [loadingKmeans, setLoadingKmeans] = useState(false);

  // Estado do Apriori (Regras de Associação)
  const [aprioriMinSup, setAprioriMinSup] = useState(0.05);
  const [aprioriMinConf, setAprioriMinConf] = useState(0.45);
  const [aprioriTarget, setAprioriTarget] = useState('GIRO');
  const [aprioriState, setAprioriState] = useState('ALL');
  const [aprioriResult, setAprioriResult] = useState<AprioriResponse | null>(null);
  const [loadingApriori, setLoadingApriori] = useState(false);

  // Estado da Árvore de Decisão + Simulador
  const [treeDepth, setTreeDepth] = useState(3);
  const [treeResult, setTreeResult] = useState<DecisionTreeResponse | null>(null);
  const [loadingTree, setLoadingTree] = useState(false);
  const [simPrice, setSimPrice] = useState(75000);
  const [simYear, setSimYear] = useState(2021);
  const [simMileage, setSimMileage] = useState(42000);
  const [simFipe, setSimFipe] = useState(96);
  const [simTrans, setSimTrans] = useState('AUTOMATICO');
  const [simState, setSimState] = useState('SP');
  const [treePrediction, setTreePrediction] = useState<TreePredictResponse | null>(null);

  const [error, setError] = useState('');

  // Carrega catálogo, perfis médios e estatísticas KDD
  useEffect(() => {
    let active = true;
    setLoadingOpts(true);
    getMiningOptions()
      .then((data) => {
        if (!active) return;
        setOptions(data);
        const match =
          data.profiles.find(
            (p) =>
              p.normalizedModel === initialModel &&
              p.vehicleYear === initialYear &&
              p.state === initialUf
          ) ||
          data.profiles.find((p) => p.normalizedModel === initialModel) ||
          data.profiles[0];

        if (match) {
          setSelectedModel(match.normalizedModel);
          setSelectedYear(match.vehicleYear);
          setSelectedState(match.state);
          setPrice(Math.round(match.medianPrice));
          setMileage(match.medianMileage);
          setTransmission(match.transmission);
        }
      })
      .catch(() => {
        if (active) setError('Erro ao carregar dados do motor KDD.');
      })
      .finally(() => {
        if (active) setLoadingOpts(false);
      });
    return () => {
      active = false;
    };
  }, [initialModel, initialYear, initialUf]);

  // Atualiza preço/km/câmbio sugeridos quando o usuário troca o carro-referência
  const applyProfile = useCallback(
    (model: string, yr: number, uf: string) => {
      if (!options) return;
      const found =
        options.profiles.find(
          (p) => p.normalizedModel === model && p.vehicleYear === yr && p.state === uf
        ) ||
        options.profiles.find((p) => p.normalizedModel === model && p.vehicleYear === yr) ||
        options.profiles.find((p) => p.normalizedModel === model);

      if (found) {
        setPrice(Math.round(found.medianPrice));
        setMileage(found.medianMileage);
        setTransmission(found.transmission);
        setSelectedYear(found.vehicleYear);
        setSelectedState(found.state);
      }
    },
    [options]
  );

  // Dispara KNN com debounce curto para manter sliders fluidos
  useEffect(() => {
    if (loadingOpts) return;
    const timer = setTimeout(() => {
      setLoadingKnn(true);
      getSimilarVehicles({
        sourceModel: selectedModel,
        sourceYear: selectedYear,
        sourceState: selectedState,
        price,
        year: selectedYear,
        mileage,
        transmission,
        targetState: selectedState,
        k: kNeighbors,
        mode,
        stateFilter,
        diverseModels,
        clusterFilter,
        clusterK: kmeansK,
        weights,
      })
        .then((res) => {
          setKnnResult(res);
          setError('');
        })
        .catch(() => setError('Erro ao calcular vizinhos KNN.'))
        .finally(() => setLoadingKnn(false));
    }, 160);
    return () => clearTimeout(timer);
  }, [
    loadingOpts,
    selectedModel,
    selectedYear,
    selectedState,
    price,
    mileage,
    transmission,
    kNeighbors,
    mode,
    stateFilter,
    diverseModels,
    clusterFilter,
    kmeansK,
    weights,
  ]);

  // Avaliação 80/20 executada uma única vez
  useEffect(() => {
    let active = true;
    getKnnEvaluation()
      .then((ev) => {
        if (active) setEvalResult(ev);
      })
      .catch(() => {
        // Avaliação opcional; não bloqueia os clusters
      });
    return () => {
      active = false;
    };
  }, []);

  // Carrega K-Means (mantém grupos disponíveis também na aba KNN)
  useEffect(() => {
    let active = true;
    setLoadingKmeans(true);
    getKMeansClusters(kmeansK, kmeansState, kmeansStatus)
      .then((km) => {
        if (!active) return;
        setKmeansResult(km);
        setError('');
        setActiveClusterId((prev) =>
          prev !== null && prev < km.clusters.length ? prev : 0
        );
        setClusterFilter((prev) =>
          prev !== null && prev < km.clusters.length ? prev : null
        );
      })
      .catch(() => {
        if (active) setError('Erro ao executar clusterização K-Means.');
      })
      .finally(() => {
        if (active) setLoadingKmeans(false);
      });
    return () => {
      active = false;
    };
  }, [kmeansK, kmeansState, kmeansStatus]);

  // Carrega Regras de Associação (Apriori) quando a aba está ativa
  useEffect(() => {
    if (tab !== 'apriori') return;
    let active = true;
    const timer = setTimeout(() => {
      setLoadingApriori(true);
      getAprioriRules(aprioriMinSup, aprioriMinConf, aprioriTarget, aprioriState)
        .then((res) => {
          if (active) {
            setAprioriResult(res);
            setError('');
          }
        })
        .catch(() => {
          if (active) setError('Erro ao minerar regras de associação (Apriori).');
        })
        .finally(() => {
          if (active) setLoadingApriori(false);
        });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, aprioriMinSup, aprioriMinConf, aprioriTarget, aprioriState]);

  // Carrega Árvore de Decisão quando a aba está ativa
  useEffect(() => {
    if (tab !== 'tree') return;
    let active = true;
    setLoadingTree(true);
    getDecisionTree(treeDepth)
      .then((res) => {
        if (active) {
          setTreeResult(res);
          setError('');
        }
      })
      .catch(() => {
        if (active) setError('Erro ao treinar Árvore de Decisão.');
      })
      .finally(() => {
        if (active) setLoadingTree(false);
      });
    return () => {
      active = false;
    };
  }, [tab, treeDepth]);

  // Simula o carro escolhido pela árvore em tempo real
  useEffect(() => {
    if (tab !== 'tree') return;
    let active = true;
    const timer = setTimeout(() => {
      predictDecisionTree({
        maxDepth: treeDepth,
        price: simPrice,
        year: simYear,
        mileage: simMileage,
        fipePercent: simFipe,
        transmission: simTrans,
        state: simState,
      })
        .then((res) => {
          if (active) setTreePrediction(res);
        })
        .catch(() => {});
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tab, treeDepth, simPrice, simYear, simMileage, simFipe, simTrans, simState]);

  const applyClusterToKnn = useCallback(
    (clusterId: number) => {
      const cluster = kmeansResult?.clusters.find((c) => c.id === clusterId);
      if (!cluster) return;
      setPrice(Math.round(cluster.centroid.avgPrice / 500) * 500);
      setSelectedYear(Math.round(cluster.centroid.avgYear));
      setMileage(Math.round(cluster.centroid.avgMileage / 1000) * 1000);
      const firstRep = cluster.sampleVehicles?.[0];
      if (firstRep) {
        setSelectedModel(firstRep.normalizedModel);
        setTransmission(firstRep.transmission);
      }
      setClusterFilter(clusterId);
      setTab('knn');
    },
    [kmeansResult]
  );

  const selectedCluster = useMemo(
    () => kmeansResult?.clusters.find((c) => c.id === activeClusterId) ?? null,
    [kmeansResult, activeClusterId]
  );

  const kddStats = knnResult?.kddStats || kmeansResult?.kddStats || options?.kddStats;
  const totalRemoved = useMemo(() => {
    if (!kddStats) return 0;
    return (
      kddStats.removedGhosts +
      kddStats.removedUnclassified +
      kddStats.removedMissingFields +
      kddStats.removedShortStay +
      kddStats.removedOutliers
    );
  }, [kddStats]);

  const availableYearsForModel = useMemo(() => {
    if (!options) return [2017, 2018, 2019, 2020, 2021, 2022, 2023];
    const yrs = Array.from(
      new Set(
        options.profiles
          .filter((p) => p.normalizedModel === selectedModel)
          .map((p) => p.vehicleYear)
      )
    ).sort((a, b) => b - a);
    return yrs.length ? yrs : options.years;
  }, [options, selectedModel]);

  return (
    <div className="dashboard-layout">
      <BackgroundAtmosphere />
      <Header />

      <main className="dashboard-main mining-page">
        {/* Cabeçalho + Troca entre KNN e K-Means */}
        <section className="mining-hero">
          <div>
            <span className="mining-badge">
              <Sparkles size={14} /> KDD · Mineração de Dados Automotivos
            </span>
            <h1 className="mining-title">Descoberta de Conhecimento (KDD) & Mineração de Dados</h1>
            <p className="mining-subtitle">
              Pipeline completo sobre a base automotiva: limpeza KDD, normalização Min-Max e 4 técnicas complementares —
              Similaridade (KNN), Clusters (K-Means), Regras de Associação (Apriori) e Árvore de Decisão (CART).
            </p>
          </div>

          <div className="segmented-control mining-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'knn'}
              className={`segmented-control__item ${tab === 'knn' ? 'segmented-control__item--active' : ''}`}
              onClick={() => setTab('knn')}
            >
              {tab === 'knn' && <span className="segmented-control__pill" />}
              <span className="segmented-control__label">Similares (KNN)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'kmeans'}
              className={`segmented-control__item ${tab === 'kmeans' ? 'segmented-control__item--active' : ''}`}
              onClick={() => setTab('kmeans')}
            >
              {tab === 'kmeans' && <span className="segmented-control__pill" />}
              <span className="segmented-control__label">Clusters (K-Means)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'apriori'}
              className={`segmented-control__item ${tab === 'apriori' ? 'segmented-control__item--active' : ''}`}
              onClick={() => setTab('apriori')}
            >
              {tab === 'apriori' && <span className="segmented-control__pill" />}
              <span className="segmented-control__label">Regras (Apriori)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tree'}
              className={`segmented-control__item ${tab === 'tree' ? 'segmented-control__item--active' : ''}`}
              onClick={() => setTab('tree')}
            >
              {tab === 'tree' && <span className="segmented-control__pill" />}
              <span className="segmented-control__label">Árvore de Decisão</span>
            </button>
          </div>
        </section>

        {/* Pipeline KDD (5 Etapas com métricas reais do banco) */}
        {kddStats && (
          <section className="kdd-pipeline" aria-label="Etapas do Pipeline KDD">
            <div className="kdd-step">
              <div className="kdd-step__icon"><Database size={16} /></div>
              <div>
                <div className="kdd-step__label">1. Seleção</div>
                <div className="kdd-step__val">{kddStats.rawCount.toLocaleString('pt-BR')} anúncios</div>
                <div className="kdd-step__desc">Tabela `listings` (5 UFs)</div>
              </div>
            </div>

            <div className="kdd-step">
              <div className="kdd-step__icon"><Filter size={16} /></div>
              <div>
                <div className="kdd-step__label">2. Limpeza</div>
                <div className="kdd-step__val">-{totalRemoved} ruídos</div>
                <div className="kdd-step__desc">
                  {kddStats.removedGhosts} ghost · {kddStats.removedUnclassified} sem classe · {kddStats.removedMissingFields} nulos · {kddStats.removedShortStay} anti-feirão · {kddStats.removedOutliers} IQR
                </div>
              </div>
            </div>

            <div className="kdd-step">
              <div className="kdd-step__icon"><SlidersHorizontal size={16} /></div>
              <div>
                <div className="kdd-step__label">3. Transformação</div>
                <div className="kdd-step__val">Min-Max [0, 1]</div>
                <div className="kdd-step__desc">
                  {kddStats.cleanCount.toLocaleString('pt-BR')} válidos ({kddStats.retentionPercent}%)
                </div>
              </div>
            </div>

            <div className="kdd-step">
              <div className="kdd-step__icon"><Cpu size={16} /></div>
              <div>
                <div className="kdd-step__label">4. Mineração</div>
                <div className="kdd-step__val">4 Técnicas</div>
                <div className="kdd-step__desc">KNN · K-Means · Apriori · Árvore</div>
              </div>
            </div>

            <div className="kdd-step">
              <div className="kdd-step__icon"><BarChart3 size={16} /></div>
              <div>
                <div className="kdd-step__label">5. Conhecimento</div>
                <div className="kdd-step__val">
                  {evalResult ? `${evalResult.accuracyPercent}% acurácia` : 'Recomendação & Perfis'}
                </div>
                <div className="kdd-step__desc">
                  {kmeansResult ? `Silhouette ${kmeansResult.silhouetteScore}` : 'Interpretação visual'}
                </div>
              </div>
            </div>
          </section>
        )}

        {error && (
          <div className="login-form__error" style={{ marginBottom: 16 }}>
            ⚠ {error}
          </div>
        )}

        {/* ── ABA 1: KNN CARROS SIMILARES ─────────────────────────────────── */}
        {tab === 'knn' && (
          <section className="mining-grid">
            {/* Painel de Configuração do Veículo e Pesos */}
            <aside className="mining-panel">
              <h2 className="mining-panel__title">1. Escolha o Carro de Referência</h2>
              <p className="mining-panel__sub">
                Selecione um modelo ou ajuste preço, ano e km para encontrar os vizinhos mais próximos.
              </p>

              <div className="mining-form-group">
                <label className="mining-label" htmlFor="knn-model">Modelo Base</label>
                <select
                  id="knn-model"
                  className="mining-select"
                  value={selectedModel}
                  onChange={(e) => {
                    const m = e.target.value;
                    setSelectedModel(m);
                    applyProfile(m, selectedYear, selectedState);
                  }}
                >
                  {(options?.models || [selectedModel]).map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <div className="mining-row-2">
                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-year">Ano</label>
                  <select
                    id="knn-year"
                    className="mining-select"
                    value={selectedYear}
                    onChange={(e) => {
                      const yr = Number(e.target.value);
                      setSelectedYear(yr);
                      applyProfile(selectedModel, yr, selectedState);
                    }}
                  >
                    {availableYearsForModel.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>

                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-state">UF do Alvo</label>
                  <select
                    id="knn-state"
                    className="mining-select"
                    value={selectedState}
                    onChange={(e) => {
                      const uf = e.target.value;
                      setSelectedState(uf);
                      applyProfile(selectedModel, selectedYear, uf);
                    }}
                  >
                    {(options?.states || ['SP', 'RJ', 'MG', 'BA', 'CE']).map((uf) => (
                      <option key={uf} value={uf}>{uf}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mining-row-2">
                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-price">Preço Desejado (R$)</label>
                  <input
                    id="knn-price"
                    type="number"
                    step={1000}
                    min={15000}
                    max={500000}
                    className="mining-input"
                    value={price}
                    onChange={(e) => setPrice(Number(e.target.value) || 0)}
                  />
                </div>

                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-km">Quilometragem</label>
                  <input
                    id="knn-km"
                    type="number"
                    step={2000}
                    min={0}
                    max={300000}
                    className="mining-input"
                    value={mileage}
                    onChange={(e) => setMileage(Number(e.target.value) || 0)}
                  />
                </div>
              </div>

              <div className="mining-row-2">
                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-trans">Câmbio</label>
                  <select
                    id="knn-trans"
                    className="mining-select"
                    value={transmission}
                    onChange={(e) => setTransmission(e.target.value)}
                  >
                    <option value="AUTOMATICO">Automático</option>
                    <option value="MANUAL">Manual</option>
                  </select>
                </div>

                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-uf-filter">Filtrar Candidatos</label>
                  <select
                    id="knn-uf-filter"
                    className="mining-select"
                    value={stateFilter}
                    onChange={(e) => setStateFilter(e.target.value)}
                  >
                    <option value="">Todas as UFs</option>
                    {(options?.states || ['SP', 'RJ', 'MG', 'BA', 'CE']).map((uf) => (
                      <option key={uf} value={uf}>Somente {uf}</option>
                    ))}
                  </select>
                </div>
              </div>

              {kmeansResult && (
                <div className="mining-form-group">
                  <label className="mining-label" htmlFor="knn-cluster-filter">
                    Perfil / Grupo K-Means (opcional)
                  </label>
                  <select
                    id="knn-cluster-filter"
                    className="mining-select"
                    value={clusterFilter === null ? '' : String(clusterFilter)}
                    onChange={(e) =>
                      setClusterFilter(e.target.value === '' ? null : Number(e.target.value))
                    }
                  >
                    <option value="">Todos os grupos K-Means</option>
                    {kmeansResult.clusters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} (~{formatBRL(c.centroid.avgPrice)})
                      </option>
                    ))}
                  </select>
                  <span className="mining-helper-hint">
                    Ou carregue um perfil pronto abaixo para preencher preço/ano/km:
                  </span>
                  <div className="mining-mode-group" style={{ marginTop: 4, marginBottom: 0 }}>
                    {kmeansResult.clusters.map((c) => (
                      <button
                        key={`preset-${c.id}`}
                        type="button"
                        className={`mining-mode-btn ${clusterFilter === c.id ? 'mining-mode-btn--active' : ''}`}
                        onClick={() => applyClusterToKnn(c.id)}
                        title={c.businessTip || c.name}
                      >
                        <span
                          className="cluster-dot-inline"
                          style={{ backgroundColor: c.color }}
                        />
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <hr className="mining-divider" />

              <h3 className="mining-panel__section">2. Parâmetros do KNN</h3>

              <div className="mining-mode-group">
                <button
                  type="button"
                  className={`mining-mode-btn ${mode === 'all' ? 'mining-mode-btn--active' : ''}`}
                  onClick={() => setMode('all')}
                >
                  Todos Similares
                </button>
                <button
                  type="button"
                  className={`mining-mode-btn ${mode === 'alternatives' ? 'mining-mode-btn--active' : ''}`}
                  onClick={() => setMode('alternatives')}
                >
                  Alternativas (Outros Modelos)
                </button>
              </div>

              <label className="mining-checkbox">
                <input
                  type="checkbox"
                  checked={diverseModels}
                  onChange={(e) => setDiverseModels(e.target.checked)}
                />
                <span>Agrupar por modelo/ano distinto (evita anúncios repetidos)</span>
              </label>

              <div className="mining-slider-row">
                <div className="mining-slider-head">
                  <span>Vizinhos (K)</span>
                  <strong>K = {kNeighbors}</strong>
                </div>
                <input
                  type="range"
                  min={3}
                  max={15}
                  value={kNeighbors}
                  onChange={(e) => setKNeighbors(Number(e.target.value))}
                />
              </div>

              <div className="mining-weights-box">
                <div className="mining-weights-title">Pesos das Variáveis Normalizadas</div>
                {(
                  [
                    ['price', 'Peso Preço'],
                    ['year', 'Peso Ano'],
                    ['mileage', 'Peso Quilometragem'],
                    ['giro', 'Peso Giro Rápido'],
                    ['transmission', 'Peso Câmbio'],
                  ] as [keyof SimilarityWeights, string][]
                ).map(([key, label]) => (
                  <div key={key} className="mining-slider-row">
                    <div className="mining-slider-head">
                      <span>{label}</span>
                      <span>{weights[key].toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={weights[key]}
                      onChange={(e) =>
                        setWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))
                      }
                    />
                  </div>
                ))}
              </div>
            </aside>

            {/* Painel Direito: Diagnóstico + Dispersão + Lista dos K Vizinhos */}
            <div className="mining-results">
              {knnResult && (
                <>
                  {/* Resumo preditivo do KNN */}
                  <div className="mining-kpi-strip">
                    <div className="mining-kpi">
                      <span className="mining-kpi__label">Preço Estimado (KNN)</span>
                      <strong className="mining-kpi__value">{formatBRL(knnResult.target.estimatedFairPrice)}</strong>
                      <span className="mining-kpi__hint">Média ponderada dos {knnResult.k} vizinhos</span>
                    </div>
                    <div className="mining-kpi">
                      <span className="mining-kpi__label">Giro Esperado</span>
                      <strong className="mining-kpi__value">{knnResult.target.estimatedDaysOnLot} dias</strong>
                      <span className="mining-kpi__hint">Classe prevista: {knnResult.target.predictedGiroClass}</span>
                    </div>
                    <div className="mining-kpi">
                      <span className="mining-kpi__label">Cluster K-Means</span>
                      <strong className="mining-kpi__value" style={{ color: knnResult.target.cluster.color }}>
                        {knnResult.target.cluster.name}
                      </strong>
                      <span className="mining-kpi__hint">Segmento automático do perfil</span>
                    </div>
                    <div className="mining-kpi">
                      <span className="mining-kpi__label">Espaço de Busca</span>
                      <strong className="mining-kpi__value">{knnResult.totalCandidates.toLocaleString('pt-BR')}</strong>
                      <span className="mining-kpi__hint">Veículos comparados após limpeza KDD</span>
                    </div>
                  </div>

                  {/* Gráfico de Dispersão Preço x Km */}
                  <div className="mining-panel">
                    <div className="mining-panel__head-inline">
                      <div>
                        <h3 className="mining-panel__title">Mapa de Vizinhança KNN (Preço × Quilometragem)</h3>
                        <p className="mining-panel__sub">
                          Passe o mouse sobre os {knnResult.k} vizinhos conectados ao veículo-alvo.
                        </p>
                      </div>
                      {loadingKnn && <span className="spinner" />}
                    </div>
                    <KnnSimilarityChart
                      target={knnResult.target}
                      neighbors={knnResult.neighbors}
                      background={knnResult.scatterBackground}
                      highlightedId={highlightedId}
                      onHighlight={setHighlightedId}
                    />
                  </div>

                  {/* Lista dos K vizinhos */}
                  <div className="mining-panel">
                    <div className="mining-panel__head-inline">
                      <div>
                        <h3 className="mining-panel__title">
                          Top {knnResult.neighbors.length} Carros Mais Parecidos{' '}
                          {mode === 'alternatives' ? '(Alternativas de Outras Marcas)' : ''}
                        </h3>
                        <p className="mining-panel__sub">
                          Ordenados pela menor distância Euclidiana normalizada (d).
                        </p>
                      </div>
                    </div>

                    <div className="knn-list">
                      {knnResult.neighbors.map((n) => (
                        <article
                          key={n.id}
                          className={`knn-card ${highlightedId === n.id ? 'knn-card--active' : ''}`}
                          onMouseEnter={() => setHighlightedId(n.id)}
                          onMouseLeave={() => setHighlightedId(null)}
                        >
                          <div className="knn-card__rank">#{n.rank}</div>

                          <div className="knn-card__main">
                            <div className="knn-card__top">
                              <div>
                                <h4 className="knn-card__name">
                                  {n.normalizedModel} <span className="knn-card__year">{n.vehicleYear}</span>
                                </h4>
                                <p className="knn-card__meta">
                                  {n.version || n.engine} · {n.transmission} · {n.city ? `${n.city}/` : ''}{n.state} ·{' '}
                                  {n.status === 'SOLD' ? 'Vendido' : 'Ativo'}
                                </p>
                              </div>
                              <div className="knn-card__price-col">
                                <strong>{formatBRL(n.price)}</strong>
                                <span>{(n.mileage / 1000).toFixed(0)} mil km · Giro {n.daysOnLot.toFixed(0)}d</span>
                              </div>
                            </div>

                            <div className="knn-card__bottom">
                              <div className="knn-card__reasons">
                                {n.reasons.map((r, idx) => (
                                  <span key={idx} className="knn-reason-tag">{r}</span>
                                ))}
                              </div>

                              <div className="knn-sim-box">
                                <div className="knn-sim-text">
                                  <strong>{n.similarityPercent}%</strong> similar <span>(d = {n.distance.toFixed(3)})</span>
                                </div>
                                <div className="knn-sim-bar">
                                  <div
                                    className="knn-sim-bar__fill"
                                    style={{ width: `${Math.min(100, Math.max(8, n.similarityPercent))}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {/* ── ABA 2: CLUSTERS K-MEANS & AVALIAÇÃO KDD ─────────────────────── */}
        {tab === 'kmeans' && (
          <section className="kmeans-layout">
            {/* Explicação prática do K-Means no produto */}
            <div className="mining-panel kmeans-purpose-banner">
              <div>
                <h2 className="mining-panel__title">Para que serve escolher um grupo do K-Means?</h2>
                <p className="mining-panel__sub" style={{ marginBottom: 0 }}>
                  Em vez de buscar um modelo específico às cegas, o <strong>K-Means</strong> agrupa automaticamente todos os
                  carros do banco por faixa de <strong>preço, ano, quilometragem e velocidade de venda (giro)</strong>.
                  Escolha um grupo abaixo para explorar os carros reais daquele perfil ou enviá-lo direto ao Buscador KNN.
                </p>
              </div>
              {kmeansResult && (
                <div className="kmeans-profile-pills">
                  <button
                    type="button"
                    className={`mining-mode-btn ${activeClusterId === null ? 'mining-mode-btn--active' : ''}`}
                    onClick={() => setActiveClusterId(null)}
                  >
                    Todos os grupos
                  </button>
                  {kmeansResult.clusters.map((c) => (
                    <button
                      key={`tab-c-${c.id}`}
                      type="button"
                      className={`mining-mode-btn ${activeClusterId === c.id ? 'mining-mode-btn--active' : ''}`}
                      onClick={() => setActiveClusterId(c.id)}
                    >
                      <span className="cluster-dot-inline" style={{ backgroundColor: c.color }} />
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Barra de controles K-Means */}
            <div className="mining-panel kmeans-controls">
              <div className="kmeans-controls__group">
                <label className="mining-label" htmlFor="km-k">Número de Clusters (K)</label>
                <div className="kmeans-k-pills" id="km-k">
                  {[2, 3, 4, 5, 6].map((kVal) => (
                    <button
                      key={kVal}
                      type="button"
                      className={`mining-mode-btn ${kmeansK === kVal ? 'mining-mode-btn--active' : ''}`}
                      onClick={() => setKmeansK(kVal)}
                    >
                      K = {kVal}
                    </button>
                  ))}
                </div>
              </div>

              <div className="kmeans-controls__group">
                <label className="mining-label" htmlFor="km-state">Região (UF)</label>
                <select
                  id="km-state"
                  className="mining-select"
                  value={kmeansState}
                  onChange={(e) => setKmeansState(e.target.value)}
                >
                  <option value="ALL">Todo o Brasil (5 UFs)</option>
                  {(options?.states || ['SP', 'RJ', 'MG', 'BA', 'CE']).map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>

              <div className="kmeans-controls__group">
                <label className="mining-label" htmlFor="km-status">Status dos Veículos</label>
                <select
                  id="km-status"
                  className="mining-select"
                  value={kmeansStatus}
                  onChange={(e) => setKmeansStatus(e.target.value)}
                >
                  <option value="ALL">Ativos + Vendidos</option>
                  <option value="ACTIVE">Somente Ativos</option>
                  <option value="SOLD">Somente Vendidos</option>
                </select>
              </div>

              <div className="kmeans-controls__group">
                <label className="mining-label" htmlFor="km-axis">Eixo X do Gráfico</label>
                <select
                  id="km-axis"
                  className="mining-select"
                  value={kmeansXAxis}
                  onChange={(e) => setKmeansXAxis(e.target.value as 'daysOnLot' | 'mileage')}
                >
                  <option value="daysOnLot">Dias em Pátio (Giro)</option>
                  <option value="mileage">Quilometragem (km)</option>
                </select>
              </div>
            </div>

            {loadingKmeans && !kmeansResult && (
              <div style={{ padding: 40, textAlign: 'center' }}>
                <span className="spinner" style={{ width: 28, height: 28 }} />
              </div>
            )}

            {kmeansResult && (
              <>
                <div className="mining-kpi-strip">
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Registros Clusterizados</span>
                    <strong className="mining-kpi__value">{kmeansResult.totalAnalyzed.toLocaleString('pt-BR')}</strong>
                    <span className="mining-kpi__hint">Convergência em {kmeansResult.iterations} iterações</span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Silhouette Score</span>
                    <strong className="mining-kpi__value">{kmeansResult.silhouetteScore}</strong>
                    <span className="mining-kpi__hint">Separação entre clusters (-1 a +1)</span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Inércia Total (WCSS)</span>
                    <strong className="mining-kpi__value">{kmeansResult.inertia.toFixed(1)}</strong>
                    <span className="mining-kpi__hint">Soma das distâncias quadradas</span>
                  </div>
                  {evalResult && (
                    <div className="mining-kpi">
                      <span className="mining-kpi__label">Validação KNN (80/20)</span>
                      <strong className="mining-kpi__value">{evalResult.accuracyPercent}% acurácia</strong>
                      <span className="mining-kpi__hint">
                        MAE: {formatBRL(evalResult.maePrice)} · {evalResult.maeDays}d
                      </span>
                    </div>
                  )}
                </div>

                {/* Gráficos: Scatter K-Means + Curva do Cotovelo */}
                <div className="kmeans-charts-grid">
                  <div className="mining-panel">
                    <div className="mining-panel__head-inline">
                      <div>
                        <h3 className="mining-panel__title">Segmentação de Mercado via K-Means (K = {kmeansResult.k})</h3>
                        <p className="mining-panel__sub">
                          Círculos com cruz indicam os centróides. Clique em um cluster abaixo para isolá-lo.
                        </p>
                      </div>
                    </div>
                    <KMeansClusterChart
                      points={kmeansResult.points}
                      clusters={kmeansResult.clusters}
                      xAxis={kmeansXAxis}
                      activeClusterId={activeClusterId}
                    />
                  </div>

                  <div className="mining-panel">
                    <h3 className="mining-panel__title">Curva do Cotovelo (Elbow Method)</h3>
                    <p className="mining-panel__sub">
                      Inércia por número de clusters (k = 2 a 6). Clique em um ponto para alterar K.
                    </p>
                    <ElbowCurveChart
                      points={kmeansResult.elbowCurve}
                      selectedK={kmeansK}
                      onSelectK={setKmeansK}
                    />

                    {evalResult && (
                      <div className="confusion-box">
                        <h4 className="confusion-title">
                          <CheckCircle2 size={15} /> Matriz de Confusão — Previsão de Giro (KNN, teste n={evalResult.testSize})
                        </h4>
                        <table className="confusion-table">
                          <thead>
                            <tr>
                              <th>Real \ Previsto</th>
                              {evalResult.classes.map((c) => (
                                <th key={c}>{c}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {evalResult.classes.map((actual) => (
                              <tr key={actual}>
                                <th>{actual}</th>
                                {evalResult.classes.map((pred) => (
                                  <td
                                    key={pred}
                                    className={actual === pred ? 'confusion-diag' : ''}
                                  >
                                    {evalResult.confusionMatrix[actual]?.[pred] ?? 0}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>

                {/* Cards detalhados de cada Cluster */}
                <div className="cluster-cards-grid">
                  {kmeansResult.clusters.map((c) => {
                    const selected = activeClusterId === c.id;
                    return (
                      <div
                        key={c.id}
                        role="button"
                        tabIndex={0}
                        className={`cluster-card ${selected ? 'cluster-card--active' : ''}`}
                        onClick={() => setActiveClusterId(selected ? null : c.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setActiveClusterId(selected ? null : c.id);
                          }
                        }}
                      >
                        <div className="cluster-card__head">
                          <span className="cluster-swatch" style={{ backgroundColor: c.color }} />
                          <div className="cluster-card__title-wrap">
                            <h4>{c.name}</h4>
                            <span>{c.count.toLocaleString('pt-BR')} veículos ({c.sharePercent}%)</span>
                          </div>
                        </div>

                        {c.businessTip && (
                          <p className="cluster-card__tip">{c.businessTip}</p>
                        )}

                        <div className="cluster-metrics-grid">
                          <div>
                            <span>Preço Médio</span>
                            <strong>{formatBRL(c.centroid.avgPrice)}</strong>
                          </div>
                          <div>
                            <span>Giro Médio</span>
                            <strong>{c.centroid.avgDaysOnLot} dias</strong>
                          </div>
                          <div>
                            <span>Ano Médio</span>
                            <strong>{c.centroid.avgYear}</strong>
                          </div>
                          <div>
                            <span>Km Média</span>
                            <strong>{Math.round(c.centroid.avgMileage / 1000)} mil km</strong>
                          </div>
                        </div>

                        <div className="cluster-top-models">
                          <span className="cluster-top-models__label">
                            <Layers size={12} /> Modelos mais frequentes:
                          </span>
                          <div className="cluster-tags">
                            {c.topModels.map((tm) => (
                              <span key={tm.model} className="knn-reason-tag">
                                {tm.model} ({tm.count})
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="cluster-card__actions">
                          <button
                            type="button"
                            className="btn btn--primary btn--sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              applyClusterToKnn(c.id);
                            }}
                          >
                            Buscar similares neste perfil (KNN) →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Lista real dos veículos do grupo selecionado */}
                {selectedCluster && (
                  <div className="mining-panel">
                    <div className="mining-panel__head-inline" style={{ marginBottom: 16 }}>
                      <div>
                        <h3 className="mining-panel__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="cluster-swatch" style={{ backgroundColor: selectedCluster.color }} />
                          Carros do Perfil: {selectedCluster.name}
                        </h3>
                        <p className="mining-panel__sub" style={{ marginBottom: 0 }}>
                          Exibindo os modelos mais representativos próximos ao centróide deste grupo. Clique em qualquer
                          carro para encontrá-lo no Buscador KNN.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn--primary btn--sm"
                        onClick={() => applyClusterToKnn(selectedCluster.id)}
                      >
                        Usar este perfil no KNN →
                      </button>
                    </div>

                    <div className="cluster-vehicles-grid">
                      {(selectedCluster.sampleVehicles ?? []).map((v) => (
                        <article key={v.id} className="cluster-vehicle-item">
                          <div>
                            <h4 className="knn-card__name">
                              {v.normalizedModel} <span className="knn-card__year">{v.vehicleYear}</span>
                            </h4>
                            <p className="knn-card__meta">
                              {v.transmission} · {v.city ? `${v.city}/` : ''}{v.state} · Giro {v.daysOnLot.toFixed(0)}d
                            </p>
                          </div>
                          <div className="cluster-vehicle-item__right">
                            <div>
                              <strong>{formatBRL(v.price)}</strong>
                              <span>{(v.mileage / 1000).toFixed(0)} mil km</span>
                            </div>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => {
                                setSelectedModel(v.normalizedModel);
                                setSelectedYear(v.vehicleYear);
                                setSelectedState(v.state);
                                setPrice(Math.round(v.price));
                                setMileage(v.mileage);
                                setTransmission(v.transmission);
                                setClusterFilter(selectedCluster.id);
                                setTab('knn');
                              }}
                            >
                              Similares →
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* ── ABA 3: REGRAS DE ASSOCIAÇÃO (APRIORI) ───────────────────────── */}
        {tab === 'apriori' && (
          <section className="kmeans-layout">
            <div className="mining-panel kmeans-purpose-banner">
              <div>
                <h2 className="mining-panel__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Network size={18} /> Para que serve o Algoritmo Apriori?
                </h2>
                <p className="mining-panel__sub" style={{ marginBottom: 0 }}>
                  Ele descobre <strong>padrões escondidos ("SE ... ENTÃO ...")</strong> nos anúncios sem precisar chutar
                  hipóteses. Veja o significado dos 3 indicadores de cada regra:
                  <strong> Suporte</strong> (em quantos % de toda a base acontece),{' '}
                  <strong>Confiança</strong> (% de acerto quando a condição ocorre) e{' '}
                  <strong>Lift</strong> (quantas vezes aumenta a chance em relação à média; acima de <strong>1.0×</strong> é associação real).
                </p>
              </div>
            </div>

            <div className="mining-panel kmeans-controls">
              <div className="kmeans-controls__group">
                <label className="mining-label" htmlFor="ap-target">Objetivo da Regra</label>
                <select
                  id="ap-target"
                  className="mining-select"
                  value={aprioriTarget}
                  onChange={(e) => setAprioriTarget(e.target.value)}
                >
                  <option value="GIRO">Explicar Velocidade de Giro (Rápido / Normal / Lento)</option>
                  <option value="FAST">Focar só no que gera Giro Rápido (≤ 15d)</option>
                  <option value="ALL">Todas as associações entre atributos</option>
                </select>
              </div>

              <div className="kmeans-controls__group">
                <label className="mining-label" htmlFor="ap-state">Região (UF)</label>
                <select
                  id="ap-state"
                  className="mining-select"
                  value={aprioriState}
                  onChange={(e) => setAprioriState(e.target.value)}
                >
                  <option value="ALL">Todo o Brasil (5 UFs)</option>
                  {(options?.states || ['SP', 'RJ', 'MG', 'BA', 'CE']).map((uf) => (
                    <option key={uf} value={uf}>{uf}</option>
                  ))}
                </select>
              </div>

              <div className="kmeans-controls__group">
                <div className="mining-slider-head">
                  <label className="mining-label" htmlFor="ap-sup">Suporte Mínimo</label>
                  <strong>{Math.round(aprioriMinSup * 100)}%</strong>
                </div>
                <input
                  id="ap-sup"
                  type="range"
                  min={0.03}
                  max={0.25}
                  step={0.01}
                  value={aprioriMinSup}
                  onChange={(e) => setAprioriMinSup(Number(e.target.value))}
                />
              </div>

              <div className="kmeans-controls__group">
                <div className="mining-slider-head">
                  <label className="mining-label" htmlFor="ap-conf">Confiança Mínima</label>
                  <strong>{Math.round(aprioriMinConf * 100)}%</strong>
                </div>
                <input
                  id="ap-conf"
                  type="range"
                  min={0.30}
                  max={0.85}
                  step={0.05}
                  value={aprioriMinConf}
                  onChange={(e) => setAprioriMinConf(Number(e.target.value))}
                />
              </div>
            </div>

            {loadingApriori && !aprioriResult && (
              <div style={{ padding: 40, textAlign: 'center' }}>
                <span className="spinner" style={{ width: 28, height: 28 }} />
              </div>
            )}

            {aprioriResult && (
              <>
                <div className="mining-kpi-strip">
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Veículos Analisados</span>
                    <strong className="mining-kpi__value">{aprioriResult.totalTransactions.toLocaleString('pt-BR')}</strong>
                    <span className="mining-kpi__hint">Transações discretizadas (cestas)</span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Conjuntos Frequentes</span>
                    <strong className="mining-kpi__value">{aprioriResult.frequentItemsetsCount}</strong>
                    <span className="mining-kpi__hint">Itemsets L1, L2 e L3 acima do suporte</span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Regras Descobertas</span>
                    <strong className="mining-kpi__value">{aprioriResult.rulesCount}</strong>
                    <span className="mining-kpi__hint">Com Lift &gt; 1.0 e confiança ≥ {aprioriResult.minConfidencePercent}%</span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Maior Lift Encontrado</span>
                    <strong className="mining-kpi__value">
                      {aprioriResult.rules[0] ? `${aprioriResult.rules[0].lift}×` : '—'}
                    </strong>
                    <span className="mining-kpi__hint">Força da associação mais relevante</span>
                  </div>
                </div>

                <div className="mining-panel">
                  <div className="mining-panel__head-inline" style={{ marginBottom: 14 }}>
                    <div>
                      <h3 className="mining-panel__title">Regras de Associação Encontradas (ordenadas por Lift)</h3>
                      <p className="mining-panel__sub" style={{ marginBottom: 0 }}>
                        Leia da esquerda para a direita: <strong>SE</strong> acontecem as características em roxo,{' '}
                        <strong>ENTÃO</strong> tende a acontecer o resultado em verde.
                      </p>
                    </div>
                    {loadingApriori && <span className="spinner" />}
                  </div>

                  {aprioriResult.rules.length === 0 ? (
                    <p className="mining-panel__sub">
                      Nenhuma regra encontrada com estes filtros. Reduza a Confiança Mínima ou o Suporte Mínimo acima.
                    </p>
                  ) : (
                    <div className="apriori-rules-list">
                      {aprioriResult.rules.map((rule, idx) => (
                        <article key={idx} className="apriori-rule-card">
                          <div className="apriori-rule-flow">
                            <span className="apriori-kw">SE</span>
                            <div className="apriori-pills">
                              {rule.antecedents.map((ant) => (
                                <span key={ant} className="apriori-item apriori-item--ant">{ant}</span>
                              ))}
                            </div>
                            <span className="apriori-kw">➜ ENTÃO</span>
                            <span className="apriori-item apriori-item--conseq">{rule.consequent}</span>
                          </div>

                          <p className="apriori-rule-explain">{rule.explanation}</p>

                          <div className="apriori-metrics">
                            <span className="apriori-metric-pill">
                              Confiança: <strong>{rule.confidencePercent}%</strong>
                            </span>
                            <span className="apriori-metric-pill">
                              Suporte: <strong>{rule.supportPercent}%</strong> ({rule.count.toLocaleString('pt-BR')} carros)
                            </span>
                            <span className="apriori-metric-pill apriri-lift">
                              Lift: <strong>{rule.lift}×</strong>
                            </span>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        {/* ── ABA 4: ÁRVORE DE DECISÃO (CART / GINI) ─────────────────────── */}
        {tab === 'tree' && (
          <section className="kmeans-layout">
            <div className="mining-panel kmeans-purpose-banner">
              <div>
                <h2 className="mining-panel__title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <GitBranch size={18} /> Como funciona a Árvore de Decisão (CART)?
                </h2>
                <p className="mining-panel__sub" style={{ marginBottom: 0 }}>
                  A árvore aprende automaticamente quais perguntas fazem melhor separação (<strong>Índice de Gini</strong>)
                  para prever se um carro vende <strong>Rápido (≤15d)</strong>, <strong>Normal (15–30d)</strong> ou{' '}
                  <strong>Lento (&gt;30d)</strong>. Teste um veículo no simulador abaixo para ver o caminho exato iluminado na árvore.
                </p>
              </div>
              <div className="kmeans-profile-pills">
                <span className="mining-label" style={{ alignSelf: 'center', marginRight: 4 }}>Profundidade máxima:</span>
                {[2, 3, 4].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`mining-mode-btn ${treeDepth === d ? 'mining-mode-btn--active' : ''}`}
                    onClick={() => setTreeDepth(d)}
                  >
                    {d} níveis
                  </button>
                ))}
              </div>
            </div>

            {loadingTree && !treeResult && (
              <div style={{ padding: 40, textAlign: 'center' }}>
                <span className="spinner" style={{ width: 28, height: 28 }} />
              </div>
            )}

            {treeResult && (
              <>
                <div className="mining-kpi-strip">
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Acurácia da Árvore</span>
                    <strong className="mining-kpi__value" style={{ color: 'var(--accent-bright)' }}>
                      {treeResult.accuracyPercent}%
                    </strong>
                    <span className="mining-kpi__hint">Em {treeResult.testSize} carros vendidos (teste 20%)</span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Comparativo vs. KNN</span>
                    <strong className="mining-kpi__value">{treeResult.knnAccuracyPercent}%</strong>
                    <span className="mining-kpi__hint">
                      Árvore vs KNN no mesmo split 80/20
                    </span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Variável Mais Importante</span>
                    <strong className="mining-kpi__value">
                      {treeResult.featureImportance[0]?.label || '—'}
                    </strong>
                    <span className="mining-kpi__hint">
                      Peso de {treeResult.featureImportance[0]?.importancePercent ?? 0}% nas decisões
                    </span>
                  </div>
                  <div className="mining-kpi">
                    <span className="mining-kpi__label">Regras Geradas (Folhas)</span>
                    <strong className="mining-kpi__value">{treeResult.rules.length}</strong>
                    <span className="mining-kpi__hint">Caminhos completos da raiz até a previsão</span>
                  </div>
                </div>

                {/* Simulador Interativo + Importância das Variáveis */}
                <div className="kmeans-charts-grid">
                  <div className="mining-panel">
                    <h3 className="mining-panel__title">Simulador: Teste um Carro na Árvore</h3>
                    <p className="mining-panel__sub">
                      Ajuste os dados do carro e veja o caminho de decisão destacado abaixo em tempo real.
                    </p>

                    <div className="mining-mode-group">
                      <button
                        type="button"
                        className="mining-mode-btn"
                        onClick={() => {
                          setSimPrice(58000);
                          setSimYear(2022);
                          setSimMileage(28000);
                          setSimFipe(94);
                          setSimTrans('MANUAL');
                          setSimState('SP');
                        }}
                      >
                        Preset: Popular Novo
                      </button>
                      <button
                        type="button"
                        className="mining-mode-btn"
                        onClick={() => {
                          setSimPrice(125000);
                          setSimYear(2021);
                          setSimMileage(45000);
                          setSimFipe(99);
                          setSimTrans('AUTOMATICO');
                          setSimState('SP');
                        }}
                      >
                        Preset: SUV Médio
                      </button>
                      <button
                        type="button"
                        className="mining-mode-btn"
                        onClick={() => {
                          setSimPrice(245000);
                          setSimYear(2019);
                          setSimMileage(72000);
                          setSimFipe(104);
                          setSimTrans('AUTOMATICO');
                          setSimState('RJ');
                        }}
                      >
                        Preset: Premium Usado
                      </button>
                    </div>

                    <div className="tree-sim-inputs">
                      <div className="mining-form-group">
                        <label className="mining-label" htmlFor="ts-price">Preço (R$)</label>
                        <input
                          id="ts-price"
                          type="number"
                          step={2000}
                          className="mining-input"
                          value={simPrice}
                          onChange={(e) => setSimPrice(Number(e.target.value) || 0)}
                        />
                      </div>
                      <div className="mining-form-group">
                        <label className="mining-label" htmlFor="ts-year">Ano</label>
                        <input
                          id="ts-year"
                          type="number"
                          min={2015}
                          max={2025}
                          className="mining-input"
                          value={simYear}
                          onChange={(e) => setSimYear(Number(e.target.value) || 2020)}
                        />
                      </div>
                      <div className="mining-form-group">
                        <label className="mining-label" htmlFor="ts-km">Km</label>
                        <input
                          id="ts-km"
                          type="number"
                          step={5000}
                          className="mining-input"
                          value={simMileage}
                          onChange={(e) => setSimMileage(Number(e.target.value) || 0)}
                        />
                      </div>
                      <div className="mining-form-group">
                        <label className="mining-label" htmlFor="ts-fipe">% FIPE</label>
                        <input
                          id="ts-fipe"
                          type="number"
                          min={70}
                          max={130}
                          className="mining-input"
                          value={simFipe}
                          onChange={(e) => setSimFipe(Number(e.target.value) || 98)}
                        />
                      </div>
                      <div className="mining-form-group">
                        <label className="mining-label" htmlFor="ts-trans">Câmbio</label>
                        <select
                          id="ts-trans"
                          className="mining-select"
                          value={simTrans}
                          onChange={(e) => setSimTrans(e.target.value)}
                        >
                          <option value="AUTOMATICO">Automático</option>
                          <option value="MANUAL">Manual</option>
                        </select>
                      </div>
                      <div className="mining-form-group">
                        <label className="mining-label" htmlFor="ts-uf">UF</label>
                        <select
                          id="ts-uf"
                          className="mining-select"
                          value={simState}
                          onChange={(e) => setSimState(e.target.value)}
                        >
                          {(options?.states || ['SP', 'RJ', 'MG', 'BA', 'CE']).map((uf) => (
                            <option key={uf} value={uf}>{uf}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {treePrediction && (
                      <div className="tree-sim-result">
                        <div>
                          <span>Previsão da Árvore:</span>
                          <strong>
                            Giro {treePrediction.predictedClass} ({treePrediction.confidencePercent}% de certeza)
                          </strong>
                        </div>
                        <p>
                          Caminho: {treePrediction.steps.join(' → ')}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mining-panel">
                    <h3 className="mining-panel__title">Importância das Variáveis (Ganho de Gini)</h3>
                    <p className="mining-panel__sub">
                      Quanto cada atributo contribuiu para decidir a velocidade de venda.
                    </p>
                    <div className="feat-imp-list">
                      {treeResult.featureImportance.map((fi) => (
                        <div key={fi.feature} className="feat-imp-row">
                          <div className="feat-imp-head">
                            <span>{fi.label}</span>
                            <strong>{fi.importancePercent}%</strong>
                          </div>
                          <div className="knn-sim-bar">
                            <div
                              className="knn-sim-bar__fill"
                              style={{ width: `${Math.max(4, fi.importancePercent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Diagrama da Árvore */}
                <div className="mining-panel">
                  <h3 className="mining-panel__title">Diagrama da Árvore de Decisão</h3>
                  <p className="mining-panel__sub">
                    Os nós destacados em dourado mostram a rota percorrida pelo veículo do simulador acima.
                  </p>
                  <DecisionTreeDiagram
                    root={treeResult.tree}
                    pathNodeIds={treePrediction?.pathNodeIds || []}
                  />
                </div>

                {/* Regras legíveis extraídas das folhas */}
                <div className="mining-panel">
                  <h3 className="mining-panel__title">Regras Extraídas da Árvore ("SE ... ENTÃO ...")</h3>
                  <p className="mining-panel__sub">
                    Cada folha da árvore vira uma regra direta que pode ser explicada em linguagem natural.
                  </p>
                  <div className="apriori-rules-list">
                    {treeResult.rules.map((r) => (
                      <div key={r.leafId} className="apriori-rule-card">
                        <div className="apriori-rule-flow">
                          <span className="apriori-kw">SE</span>
                          <div className="apriori-pills">
                            {r.conditions.map((c, idx) => (
                              <span key={idx} className="apriori-item apriori-item--ant">{c}</span>
                            ))}
                          </div>
                          <span className="apriori-kw">➜ ENTÃO</span>
                          <span className="apriori-item apriori-item--conseq">
                            Giro {r.predictedClass} ({r.confidencePercent}% · {r.samples} carros)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
