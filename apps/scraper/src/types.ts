// ============================================================
// Tipos do Scraper Webmotors v2 — Giro Rápido
// ============================================================

// --- Input / Configuração ---

export interface ScraperInput {
  /** Estado (ex: "SP", "RJ"). Null = Brasil todo */
  state: string | null;
  /** Preço máximo do filtro */
  maxPrice: number;
  /** Preço mínimo (opcional) */
  minPrice: number | null;
  /** Limite de veículos coletados. Null = todos */
  maxItems: number | null;
  /** "PJ" (lojas), "PF" (particulares), "ALL" */
  sellerType: "PJ" | "PF" | "ALL";
  /** Ordenação: 1=relevância, 2=menor preço */
  displayOrder: number;
  /** Se deve buscar API de detalhe para obter CreatedDate */
  fetchDetailForPublishedAt: boolean;
  /** Requests simultâneas à API de detalhe */
  detailConcurrency: number;
  /** Delay em ms entre requests de detalhe */
  detailDelayMs: number;
  /** URL de conexão ao Redis (ex: redis://localhost:6379) */
  redisUrl: string | null;
  /** Nome do Redis Stream de eventos (padrão: girorapido:events) */
  redisStreamKey: string;
  /** Lista de proxies residenciais (self-hosted) */
  proxyUrls: string[];
  /** Tamanho do salto de preço por fatia (padrão: 5000) */
  priceSliceStep?: number;
  /** Se deve auto-subdividir fatias com mais de 9.000 resultados */
  autoSubdivideOverLimit?: boolean;
  /** Se deve encerrar com antecedência caso Count restante seja 0 (padrão: true) */
  earlyExitOnZeroCount?: boolean;
  /** Se deve resetar o checkpoint e recomeçar do zero */
  resetCheckpoint?: boolean;
  /** Sobrescrever minPrice via CLI/input */
  fromPrice?: number;
  /** Sobrescrever maxPrice via CLI/input */
  toPrice?: number;
  /** Executar apenas uma fatia específica (ex: "0-30000") */
  singleSlice?: string;
}

// --- Resposta da API de Listagem (/api/search/car) ---

export interface WebmotorsSearchResponse {
  SearchResults: WebmotorsSearchResult[];
  Count: number;
  Filters: unknown[];
  FilterCustom: Record<string, unknown>;
  SEO: Record<string, unknown>;
  Pagination: {
    TotalPages: number;
    CurrentPage: number;
  };
}

export interface WebmotorsSearchResult {
  UniqueId: number;
  Media: {
    Photos: Array<{ PhotoPath: string; Order: number }>;
  };
  PhotoPath: string;
  Specification: {
    Title: string;
    Make: { id: number; Value: string };
    Model: { id: number; Value: string };
    Version: { id: number; Value: string };
    YearFabrication: string;
    YearModel: number;
    Odometer: number;
    Transmission: string;
    NumberPorts: string;
    BodyType: string;
    Auction: boolean;
    VehicleAttributes: Array<{ Name: string }>;
    Armored: string;
    Color: { IdPrimary: string; Primary: string };
    EngineSize: string;
    HorsePower: string;
    Traction: string;
    TrunkCapacity?: string;
    FuelTankCapacity?: string;
    WheelSize?: string;
  };
  Seller: {
    Id: number;
    SellerType: string;
    City: string;
    State: string;
    AdType: { id: number; Value: string };
    BudgetInvestimento: number;
    DealerScore: number;
    CarDelivery: boolean;
    TrocaComTroco: boolean;
    ExceededPlan: boolean;
    FantasyName: string;
    IsCtaWhatsApp: boolean;
    AnswerQuickly: boolean;
    Localization: Array<{
      State: string;
      City: string;
      Country: string;
      Neighborhood: string;
      ZipCode: string;
      AbbrState: string;
    }>;
  };
  Prices: {
    Price: number;
    SearchPrice: number;
  };
  ListingType: string;
  ProductCode: string;
  Channels: Array<{ id: number; Value: string }>;
  LongComment: string;
  FipePercent: number | null;
  IsElegibleVehicleInspection: boolean;
  IsElegible360View: boolean;
  MediaZeroKm: boolean;
  GoodDeal?: boolean;
}

// --- Resposta da API de Detalhe (/api/detail/car/...) ---

export interface WebmotorsDetailResponse {
  UniqueId: number;
  /** Data de criação/publicação do anúncio — o campo que precisamos */
  CreatedDate: string;
  Prices: {
    Price: string;
    SearchPrice: string;
  };
  Specification: {
    DatePublished: string;
    Make: { id: number; Value: string };
    Model: { id: number; Value: string };
    Version: { id: number; Value: string };
    YearFabrication: string;
    YearModel: string;
    Odometer: string;
    Transmission: string;
    Fuel: string;
    FinalPlate: string;
    Armored: string;
    BodyType: string;
    Color: { IdPrimary: string; Primary: string };
    Colors: Array<{ IdPrimary: string; Primary: string }>;
    Optionals: Array<{ _id: number; Name: string }>;
    LifeStyle: Array<{ Value: string }>;
    VehicleAttributes: Array<{ Name: string }>;
    NumberPorts: string;
    Title: string;
    Evaluation?: {
      FIPEId: string;
      FIPE: number;
    };
    EngineSize?: string;
    HorsePower?: string;
    Traction?: string;
  };
  Seller: {
    Id: number;
    SellerType: string;
    FirstName?: string;
    City: string;
    State: string;
    AdType: { id: number; Value: string };
    CreatedDate: string;
    FantasyName?: string;
    Localization: Array<{
      State: string;
      City: string;
      Country: string;
      ZipCode: string;
      AbbrState: string;
    }>;
  };
  LongComment: string;
  ListingType: string;
  ProductCode: string;
  FipePercent: number | null;
  GoodDeal: boolean;
}

// --- Payload de Saída do Scraper (dados completos) ---

export interface ScrapedVehicle {
  // Campos obrigatórios do backend
  externalId: string;
  portal: "Webmotors";
  model: string;
  price: number;
  location: string;
  seenAt: string;
  publishedAt: string | null;

  // Campos extras coletados
  brand: string;
  version: string;
  yearFabrication: number;
  yearModel: number;
  odometer: number;
  fipePercent: number | null;
  sellerType: string;
  sellerAdType: string;
  sellerName: string;
  city: string;
  state: string;
  /** CEP do anunciante, só dígitos (8). Vazio quando o portal não informa. */
  zipCode: string;
  /** Bairro do anunciante. Vazio quando o portal não informa. */
  neighborhood: string;
  bodyType: string;
  transmission: string;
  color: string;
  armored: string;
  vehicleAttributes: string[];
  goodDeal: boolean;
  auction: boolean;
  longComment: string;
  url: string;
}




// --- Cache de IDs já vistos ---

export interface SeenIdsCache {
  /** Mapa de externalId → publishedAt (ou null se nunca buscou detalhe) */
  [externalId: string]: string | null;
}


// --- Particionamento de Fatias de Preço (Orquestrador em Lotes) ---

export interface PriceSlice {
  id: string;
  minPrice: number;
  maxPrice: number;
  label: string;
}

export interface SliceGenerationOptions {
  minPrice?: number | null;
  maxPrice: number;
  defaultStep?: number;
  autoSubdivide?: boolean;
}

export interface ScraperCheckpoint {
  updatedAt: string;
  completedSlices: string[];
  totalVehiclesScraped: number;
  lastSliceId?: string;
}
