-- V1__initial_schema.sql
-- Schema consolidado (docs/dados.md, Parte 1). Migration aplicada nunca é editada: mudança = nova V{n}.


-- Catálogo aberto: alimentado pela ingestão de provedores estruturados (Webmotors).
CREATE TABLE vehicle_models (
    id         SERIAL PRIMARY KEY,
    brand      VARCHAR(100) NOT NULL,
    model      VARCHAR(255) NOT NULL,
    normalized VARCHAR(255) NOT NULL GENERATED ALWAYS AS (brand || ' ' || model) STORED,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT uq_vehicle_models_brand_model UNIQUE (brand, model)
);


-- Fato: 1 linha por anúncio por portal. Escrita só pelo worker.
CREATE TABLE listings (
    id               UUID PRIMARY KEY,
    portal           VARCHAR(50)  NOT NULL,
    external_id      VARCHAR(100) NOT NULL,

    brand            VARCHAR(100),
    model            VARCHAR(255),
    normalized_model VARCHAR(255) NOT NULL,
    raw_model        VARCHAR(255),
    vehicle_year     INTEGER,
    version          VARCHAR(255),
    engine           VARCHAR(20),
    transmission     VARCHAR(30),

    state            VARCHAR(2)   NOT NULL,
    city             VARCHAR(100),

    price            NUMERIC(12, 2) NOT NULL,
    mileage          INTEGER,
    store            VARCHAR(255),
    original_url     TEXT,

    published_at     TIMESTAMPTZ,
    first_seen_at    TIMESTAMPTZ  NOT NULL,
    last_seen_at     TIMESTAMPTZ  NOT NULL,
    status           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    sold_at          TIMESTAMPTZ,
    is_ghost         BOOLEAN      NOT NULL DEFAULT FALSE,

    attributes       JSONB        NOT NULL DEFAULT '{}',

    CONSTRAINT uq_listings_portal_external_id UNIQUE (portal, external_id),
    CONSTRAINT chk_listings_status   CHECK (status IN ('ACTIVE', 'SOLD')),
    CONSTRAINT chk_listings_sold_at  CHECK ((status = 'ACTIVE' AND sold_at IS NULL)
                                         OR (status = 'SOLD'   AND sold_at IS NOT NULL)),
    CONSTRAINT chk_listings_state    CHECK (length(state) = 2),
    CONSTRAINT chk_listings_price    CHECK (price >= 0),
    CONSTRAINT chk_listings_mileage  CHECK (mileage IS NULL OR mileage >= 0),
    CONSTRAINT chk_listings_year     CHECK (vehicle_year IS NULL OR vehicle_year >= 1900),
    CONSTRAINT chk_listings_dates    CHECK (last_seen_at >= first_seen_at)
);

-- Ranking/detalhe: anúncios ativos por UF.
CREATE INDEX idx_listings_status_state ON listings (status, state);

-- Detalhe da linha modelo + ano + UF + cidade.
CREATE INDEX idx_listings_model_year_place ON listings (normalized_model, vehicle_year, state, city);

-- Detecção de ghost (anúncio sem ser visto há muito tempo).
CREATE INDEX idx_listings_last_seen_at ON listings (last_seen_at);

-- GiroEngineJob: vendidos dentro da janela de 30 dias, sem varrer o histórico de vendas.
CREATE INDEX idx_listings_sold_at ON listings (sold_at) WHERE status = 'SOLD';

COMMENT ON COLUMN listings.brand IS 'Marca canônica (catálogo vehicle_models); NULL se não classificado.';
COMMENT ON COLUMN listings.model IS 'Modelo canônico (catálogo vehicle_models); NULL se não classificado.';
COMMENT ON COLUMN listings.normalized_model IS 'brand || '' '' || model, ou NAO_CLASSIFICADO (fora das métricas).';
COMMENT ON COLUMN listings.raw_model IS 'Texto original do modelo vindo do portal, antes da normalização.';
COMMENT ON COLUMN listings.vehicle_year IS 'Ano-modelo; NULL fica fora das métricas.';
COMMENT ON COLUMN listings.engine IS 'Cilindrada extraída da versão (ex: 1.0, 1.6) ou ELETRICO; NULL se desconhecida.';
COMMENT ON COLUMN listings.state IS 'UF do anunciante (ex: SP).';
COMMENT ON COLUMN listings.published_at IS 'Data de publicação informada pelo portal; pode faltar.';
COMMENT ON COLUMN listings.first_seen_at IS 'Primeira vez que o anúncio foi coletado. Início do pátio = COALESCE(published_at, first_seen_at).';
COMMENT ON COLUMN listings.attributes IS 'Campos extras do provedor (fipePercent, color, bodyType...). Vira coluna quando entrar em filtro ou métrica.';


-- Histórico de preço: 1 linha na criação + 1 linha a cada mudança de preço.
CREATE TABLE listing_price_history (
    listing_id  UUID           NOT NULL REFERENCES listings (id) ON DELETE CASCADE,
    price       NUMERIC(12, 2) NOT NULL,
    observed_at TIMESTAMPTZ    NOT NULL,

    CONSTRAINT pk_listing_price_history PRIMARY KEY (listing_id, observed_at),
    CONSTRAINT chk_listing_price_history_price CHECK (price >= 0)
);


-- Read model do dashboard: escrito só pelo worker (GiroEngineJob), lido pelo backend.
CREATE TABLE model_market_metrics (
    normalized_model      VARCHAR(255)   NOT NULL,
    vehicle_year          INTEGER        NOT NULL,
    state                 VARCHAR(2)     NOT NULL,
    city                  VARCHAR(100)   NOT NULL DEFAULT '',
    period_days           SMALLINT       NOT NULL,

    brand                 VARCHAR(100)   NOT NULL,

    active_count          INTEGER        NOT NULL DEFAULT 0,
    new_count             INTEGER        NOT NULL DEFAULT 0,
    sold_count            INTEGER        NOT NULL DEFAULT 0,

    avg_days_on_lot       NUMERIC(10, 2),
    median_days_on_lot    NUMERIC(10, 2),
    median_stock_age_days NUMERIC(10, 2),

    avg_price_active      NUMERIC(12, 2),
    median_price_active   NUMERIC(12, 2),
    avg_price_sold        NUMERIC(12, 2),
    median_price_sold     NUMERIC(12, 2),

    ranking_score         NUMERIC(12, 4) NOT NULL DEFAULT 0,
    updated_at            TIMESTAMPTZ    NOT NULL,

    CONSTRAINT pk_model_market_metrics
        PRIMARY KEY (normalized_model, vehicle_year, state, city, period_days),
    CONSTRAINT chk_mmm_period CHECK (period_days IN (7, 30)),
    CONSTRAINT chk_mmm_counts CHECK (active_count >= 0 AND new_count >= 0 AND sold_count >= 0),
    CONSTRAINT chk_mmm_days   CHECK ((avg_days_on_lot IS NULL OR avg_days_on_lot >= 0)
                                 AND (median_days_on_lot IS NULL OR median_days_on_lot >= 0)
                                 AND (median_stock_age_days IS NULL OR median_stock_age_days >= 0))
);

-- Consulta principal do dashboard: UF + cidade + período, ordenado por score.
CREATE INDEX idx_mmm_place_period_score
    ON model_market_metrics (state, city, period_days, ranking_score DESC);

COMMENT ON COLUMN model_market_metrics.city IS 'Cidade; '''' = linha da UF inteira (inclui anúncios sem cidade).';
COMMENT ON COLUMN model_market_metrics.active_count IS 'Anúncios ativos no momento do cálculo (igual em 7 e 30).';
COMMENT ON COLUMN model_market_metrics.new_count IS 'Anúncios com início do pátio dentro do período.';
COMMENT ON COLUMN model_market_metrics.sold_count IS 'Vendas no período com duração válida (sold_at >= início do pátio).';
COMMENT ON COLUMN model_market_metrics.avg_days_on_lot IS 'Média de dias de pátio das vendas do período; NULL sem vendas.';
COMMENT ON COLUMN model_market_metrics.median_stock_age_days IS 'Mediana da idade dos anúncios ativos; NULL sem estoque.';
COMMENT ON COLUMN model_market_metrics.ranking_score IS 'sold_count / (avg_days_on_lot + 5); 0 sem vendas.';


CREATE TABLE users (
    id            UUID PRIMARY KEY,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role          VARCHAR(50)  NOT NULL,

    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_role CHECK (role IN ('USER', 'ADMIN'))
);

CREATE INDEX idx_users_email ON users (email);
