/* ── Auth Types ────────────────────────────────────────────── */

export interface LoginRequest {
  email: string;
  password: string;
}

export interface AuthResponse {
  token: string;
}

/** Plano de assinatura (mesmos valores do enum Plan do backend). */
export type PlanId = 'STANDARD' | 'ULTIMATE';

/** Payload de POST /billing/checkout: e-mail válido, senha de 8 a 100 caracteres e o plano escolhido. */
export interface RegisterRequest {
  email: string;
  password: string;
  plan: PlanId;
}

/* ── Ranking Types ────────────────────────────────────────── */

/** Identifica uma linha do ranking. `vehicleYear = 0` = todos os anos do modelo. */
export interface RankingRowKey {
  normalizedModel: string;
  vehicleYear: number;
}

/** Linha da tabela (modelo + ano, ou modelo com todos os anos). Métricas nulas = sem dado no período. */
export interface RankingItem extends RankingRowKey {
  position: number;
  brand: string;
  /** Mediana de dias de pátio das vendas no período; null quando não houve venda. */
  medianDaysOnLot: number | null;
  /** Preço mediano dos anúncios ativos; null sem estoque. */
  medianPriceActive: number | null;
  soldCount: number;
  newCount: number;
  activeCount: number;
  /** Mediana da idade dos anúncios ativos (dias); null sem estoque. */
  medianStockAgeDays: number | null;
  rankingScore: number;
}

export interface RankingResponse {
  content: RankingItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/* ── Oportunidades de particular ──────────────────────────── */

/** Anúncio de particular com a margem estimada. Campos nulos = o dado não existe. */
export interface OpportunityItem extends RankingRowKey {
  externalId: string;
  brand: string;
  version: string | null;
  price: number;
  oldPrice: number | null;
  referencePrice: number;
  marginValue: number;
  marginPercent: number;
  /** Desconto acima do limite de sanidade: pode ser golpe ou erro de digitação. */
  verify: boolean;
  mileage: number | null;
  referenceMileage: number | null;
  city: string | null;
  neighborhood: string | null;
  state: string;
  publishedAt: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  imageUrl: string | null;
  hasAuction: boolean | null;
  isSettled: boolean | null;
  medianDaysOnLot: number | null;
  rank: number | null;
  url: string;
}

export interface OpportunityResponse {
  content: OpportunityItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  /** false = a coleta de particular ainda não cobre a UF. */
  covered: boolean;
}

/** Alvo do top 30 da semana com as oportunidades dele. */
export interface OpportunityModel extends RankingRowKey {
  rank: number;
  medianDaysOnLot: number | null;
  opportunityCount: number;
  bestMargin: number | null;
  /** Tem anúncios, mas nenhum com preço FIPE de referência. */
  noReference: boolean;
}

export const opportunityModelKey = (m: RankingRowKey): string => `${m.normalizedModel}|${m.vehicleYear}`;

export interface OpportunityFilters {
  city: string;
  brand: string;
  search: string;
}

/* ── Overview Types ───────────────────────────────────────── */

/** Ponto da matriz: só linhas com venda e preço no período. */
export interface MatrixPoint extends RankingRowKey {
  medianDaysOnLot: number;
  medianPriceActive: number;
  soldCount: number;
}

/** KPIs (contagens somadas, médias ponderadas) e pontos da matriz para os filtros atuais. */
export interface RankingOverview {
  rowCount: number;
  activeCount: number;
  newCount: number;
  soldCount: number;
  weightedAvgDaysOnLot: number | null;
  weightedAvgPriceActive: number | null;
  top: MatrixPoint | null;
  matrix: MatrixPoint[];
}

/* ── Detail Types ─────────────────────────────────────────── */

export interface ListingSummary {
  store: string | null;
  price: number;
  mileage: number | null;
  vehicleYear: number | null;
  version: string | null;
  engine: string | null;
  transmission: string | null;
  city: string | null;
  /** Idade do anúncio em dias. */
  daysOnLot: number;
  originalUrl: string | null;
}

export interface RowMetrics {
  brand: string;
  activeCount: number;
  newCount: number;
  soldCount: number;
  avgDaysOnLot: number | null;
  medianDaysOnLot: number | null;
  medianStockAgeDays: number | null;
  avgPriceActive: number | null;
  medianPriceActive: number | null;
  avgPriceSold: number | null;
  medianPriceSold: number | null;
  rankingScore: number;
  updatedAt: string;
}

export interface YearSummary {
  vehicleYear: number;
  medianPriceActive: number | null;
  medianDaysOnLot: number | null;
  soldCount: number;
  activeCount: number;
}

export interface RankingDetail extends RankingRowKey {
  metrics: RowMetrics;
  priceRange: { min: number | null; max: number | null };
  listingsTotal: number;
  /** Até 50 anúncios ativos, do mais barato ao mais caro. */
  listings: ListingSummary[];
  /** Outros anos do mesmo modelo na mesma UF/cidade/período. */
  otherYears: YearSummary[];
}

/* ── Filter Types ─────────────────────────────────────────── */

/** Janela móvel das métricas de giro (calculadas pelo Worker a partir das vendas). */
export type PeriodType = 'LAST_30_DAYS' | 'LAST_7_DAYS';

/* ── Ranking Filter Types ─────────────────────────────────── */

/** Filtro de mínimo de vendas na janela. */
export type MinSalesFilter = 'all' | 'min5' | 'min10';

/** Colunas ordenáveis da tabela. */
export type SortColumn = 'days' | 'price' | 'sales' | 'stock' | 'model';

/** Direção de ordenação. */
export type SortDirection = 'ASC' | 'DESC' | null;

/** Objeto consolidado de todos os filtros de ranking. Faixas usam null para "sem limite". */
export interface RankingFilters {
  search: string;
  brand: string;
  city: string;
  minPrice: number | null;
  maxPrice: number | null;
  minDays: number | null;
  maxDays: number | null;
  minYear: number | null;
  maxYear: number | null;
  minSales: MinSalesFilter;
  sortBy: SortColumn | null;
  sortDirection: SortDirection;
}

/** Valor padrão dos filtros. */
export const DEFAULT_RANKING_FILTERS: RankingFilters = {
  search: '',
  brand: '',
  city: '',
  minPrice: null,
  maxPrice: null,
  minDays: null,
  maxDays: null,
  minYear: null,
  maxYear: null,
  minSales: 'all',
  sortBy: null,
  sortDirection: null,
};

/** Atalho de 1 clique que preenche os dois lados de uma faixa. */
export interface RangePreset {
  label: string;
  min: number | null;
  max: number | null;
}

export const PRICE_PRESETS: RangePreset[] = [
  { label: 'Até R$ 50 mil', min: null, max: 50000 },
  { label: 'R$ 50k – 80k', min: 50000, max: 80000 },
  { label: 'R$ 80k – 120k', min: 80000, max: 120000 },
  { label: 'Acima de R$ 120k', min: 120000, max: null },
];

/**
 * Mesmas faixas das badges da tabela (≤ 15, > 15 e ≤ 30, > 30). A mediana de dias tem 2 casas
 * decimais, então os limites inferiores são 15.01/30.01 — com 16/31, 15.5 não caberia em nenhuma.
 */
export const GIRO_PRESETS: RangePreset[] = [
  { label: 'Rápido (até 15 dias)', min: null, max: 15 },
  { label: 'Normal (15 a 30 dias)', min: 15.01, max: 30 },
  { label: 'Lento (mais de 30 dias)', min: 30.01, max: null },
];

export const YEAR_PRESETS: RangePreset[] = [
  { label: '2022 ou mais novo', min: 2022, max: null },
  { label: '2019 – 2021', min: 2019, max: 2021 },
  { label: 'Até 2018', min: null, max: 2018 },
];

/** Faixas de giro (usado nos rótulos de status da landing page). */
export type GiroFilter = 'all' | 'fast' | 'normal' | 'slow';

export const GIRO_FILTER_LABELS: Record<GiroFilter, string> = {
  all: 'Todos',
  fast: 'Alta Saída',
  normal: 'Giro Regular',
  slow: 'Giro Lento',
};

/** Rótulos das opções de mínimo de vendas. */
export const MIN_SALES_LABELS: Record<MinSalesFilter, string> = {
  all: 'Qualquer qtd.',
  min5: '≥ 5 vendas',
  min10: '≥ 10 vendas',
};

export interface BrazilianState {
  uf: string;
  name: string;
}

export const BRAZILIAN_STATES: BrazilianState[] = [
  { uf: 'AC', name: 'Acre' },
  { uf: 'AL', name: 'Alagoas' },
  { uf: 'AM', name: 'Amazonas' },
  { uf: 'AP', name: 'Amapá' },
  { uf: 'BA', name: 'Bahia' },
  { uf: 'CE', name: 'Ceará' },
  { uf: 'DF', name: 'Distrito Federal' },
  { uf: 'ES', name: 'Espírito Santo' },
  { uf: 'GO', name: 'Goiás' },
  { uf: 'MA', name: 'Maranhão' },
  { uf: 'MG', name: 'Minas Gerais' },
  { uf: 'MS', name: 'Mato Grosso do Sul' },
  { uf: 'MT', name: 'Mato Grosso' },
  { uf: 'PA', name: 'Pará' },
  { uf: 'PB', name: 'Paraíba' },
  { uf: 'PE', name: 'Pernambuco' },
  { uf: 'PI', name: 'Piauí' },
  { uf: 'PR', name: 'Paraná' },
  { uf: 'RJ', name: 'Rio de Janeiro' },
  { uf: 'RN', name: 'Rio Grande do Norte' },
  { uf: 'RO', name: 'Rondônia' },
  { uf: 'RR', name: 'Roraima' },
  { uf: 'RS', name: 'Rio Grande do Sul' },
  { uf: 'SC', name: 'Santa Catarina' },
  { uf: 'SE', name: 'Sergipe' },
  { uf: 'SP', name: 'São Paulo' },
  { uf: 'TO', name: 'Tocantins' },
];

/** Nível das linhas: modelo + ano (padrão) ou modelo com todos os anos. */
export type RankingLevel = 'year' | 'model';

export const LEVEL_LABELS: Record<RankingLevel, string> = {
  year: 'Por ano',
  model: 'Por modelo',
};

export const PERIOD_LABELS: Record<PeriodType, string> = {
  LAST_30_DAYS: 'Últimos 30 Dias',
  LAST_7_DAYS: 'Últimos 7 Dias',
};


/* ── Mineração de Dados (KDD / KNN / K-Means) ─────────────── */

export interface NormalizationBound {
  min: number;
  max: number;
}

export interface KddStats {
  rawCount: number;
  removedGhosts: number;
  removedUnclassified: number;
  removedMissingFields: number;
  removedShortStay: number;
  removedOutliers: number;
  cleanCount: number;
  activeCount: number;
  soldCount: number;
  retentionPercent: number;
  iqrBounds: {
    q1: number;
    q3: number;
    upperFence: number;
  };
  normalization: {
    price: NormalizationBound;
    year: NormalizationBound;
    mileage: NormalizationBound;
    giro: NormalizationBound;
  };
}

export interface GroupProfile {
  brand: string;
  normalizedModel: string;
  vehicleYear: number;
  state: string;
  count: number;
  medianPrice: number;
  medianMileage: number;
  medianDaysOnLot: number;
  transmission: string;
  engine: string;
}

export interface MiningOptionsResponse {
  models: string[];
  states: string[];
  years: number[];
  profiles: GroupProfile[];
  kddStats: KddStats;
}

export interface SimilarityWeights {
  price: number;
  year: number;
  mileage: number;
  giro: number;
  transmission: number;
  state: number;
}

export interface SimilarVehiclesRequest {
  sourceModel?: string;
  sourceYear?: number;
  sourceState?: string;
  price?: number;
  year?: number;
  mileage?: number;
  transmission?: string;
  targetState?: string;
  expectedDays?: number;
  k: number;
  mode: 'all' | 'alternatives';
  stateFilter?: string;
  statusFilter?: 'ALL' | 'ACTIVE' | 'SOLD';
  diverseModels?: boolean;
  clusterFilter?: number | null;
  clusterK?: number;
  weights?: SimilarityWeights;
}

export interface SimilarVehicleNeighbor {
  rank: number;
  id: string;
  brand: string;
  normalizedModel: string;
  vehicleYear: number;
  version: string;
  engine: string;
  transmission: string;
  state: string;
  city: string;
  price: number;
  mileage: number;
  status: 'ACTIVE' | 'SOLD';
  daysOnLot: number;
  fipePercent: number;
  color: string;
  store: string;
  distance: number;
  similarityPercent: number;
  priceDiffPercent: number;
  kmDiff: number;
  yearDiff: number;
  sameTransmission: boolean;
  sameState: boolean;
  reasons: string[];
}

export interface ScatterBgPoint {
  id: string;
  label: string;
  price: number;
  mileage: number;
  year: number;
  daysOnLot: number;
  state: string;
}

export interface SimilarVehiclesResponse {
  target: {
    normalizedModel: string;
    price: number;
    vehicleYear: number;
    mileage: number;
    transmission: string;
    state: string;
    expectedDays: number;
    estimatedFairPrice: number;
    estimatedDaysOnLot: number;
    predictedGiroClass: 'Rápido' | 'Normal' | 'Lento';
    cluster: {
      id: number;
      name: string;
      color: string;
    };
  };
  weights: SimilarityWeights;
  mode: 'all' | 'alternatives';
  k: number;
  totalCandidates: number;
  neighbors: SimilarVehicleNeighbor[];
  scatterBackground: ScatterBgPoint[];
  kddStats: KddStats;
}

export interface ClusterSampleVehicle {
  id: string;
  brand: string;
  normalizedModel: string;
  vehicleYear: number;
  version: string;
  transmission: string;
  state: string;
  city: string;
  price: number;
  mileage: number;
  daysOnLot: number;
  status: 'ACTIVE' | 'SOLD';
}

export interface KMeansClusterSummary {
  id: number;
  name: string;
  businessTip?: string;
  color: string;
  count: number;
  sharePercent: number;
  normalizedCentroid: number[];
  centroid: {
    avgPrice: number;
    avgMileage: number;
    avgYear: number;
    avgDaysOnLot: number;
    avgFipePercent: number;
  };
  topModels: { model: string; count: number }[];
  sampleVehicles: ClusterSampleVehicle[];
}

export interface ElbowPoint {
  k: number;
  inertia: number;
}

export interface ClusterScatterPoint {
  id: string;
  model: string;
  year: number;
  price: number;
  mileage: number;
  daysOnLot: number;
  state: string;
  status: string;
  transmission: string;
  clusterId: number;
}

export interface KMeansResponse {
  k: number;
  state: string;
  status: string;
  totalAnalyzed: number;
  iterations: number;
  inertia: number;
  silhouetteScore: number;
  elbowCurve: ElbowPoint[];
  clusters: KMeansClusterSummary[];
  points: ClusterScatterPoint[];
  kddStats: KddStats;
}

export interface KnnEvaluationResponse {
  trainSize: number;
  testSize: number;
  k: number;
  accuracyPercent: number;
  maePrice: number;
  maeDays: number;
  classes: string[];
  confusionMatrix: Record<string, Record<string, number>>;
}

/* ── Regras de Associação (Apriori) & Árvore de Decisão ───── */

export interface AprioriRule {
  antecedents: string[];
  consequent: string;
  count: number;
  supportPercent: number;
  confidencePercent: number;
  lift: number;
  explanation: string;
}

export interface AprioriItemFreq {
  item: string;
  count: number;
  supportPercent: number;
}

export interface AprioriResponse {
  totalTransactions: number;
  minSupportPercent: number;
  minConfidencePercent: number;
  targetConsequent: string;
  state: string;
  frequentItemsetsCount: number;
  rulesCount: number;
  rules: AprioriRule[];
  topItems: AprioriItemFreq[];
}

export interface DecisionTreeNode {
  id: number;
  isLeaf: boolean;
  depth: number;
  feature?: string;
  featureLabel?: string;
  threshold?: number;
  leftLabel?: string;
  rightLabel?: string;
  samples: number;
  gini: number;
  classCounts: Record<string, number>;
  predictedClass: 'Rápido' | 'Normal' | 'Lento';
  confidencePercent: number;
  left?: DecisionTreeNode;
  right?: DecisionTreeNode;
}

export interface DecisionTreeRule {
  leafId: number;
  conditions: string[];
  predictedClass: 'Rápido' | 'Normal' | 'Lento';
  confidencePercent: number;
  samples: number;
}

export interface FeatureImportanceItem {
  feature: string;
  label: string;
  importancePercent: number;
}

export interface DecisionTreeResponse {
  maxDepth: number;
  trainSize: number;
  testSize: number;
  accuracyPercent: number;
  knnAccuracyPercent: number;
  classes: string[];
  confusionMatrix: Record<string, Record<string, number>>;
  featureImportance: FeatureImportanceItem[];
  tree: DecisionTreeNode;
  rules: DecisionTreeRule[];
}

export interface TreePredictRequest {
  maxDepth: number;
  price: number;
  year: number;
  mileage: number;
  fipePercent: number;
  transmission: string;
  state: string;
}

export interface TreePredictResponse {
  predictedClass: 'Rápido' | 'Normal' | 'Lento';
  confidencePercent: number;
  samples: number;
  pathNodeIds: number[];
  steps: string[];
}
