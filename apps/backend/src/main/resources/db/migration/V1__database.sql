-- V1__database.sql

CREATE TABLE listings (
    id UUID PRIMARY KEY,
    external_id VARCHAR(100) NOT NULL,
    portal VARCHAR(50) NOT NULL,
    normalized_model VARCHAR(255) NOT NULL,
    price NUMERIC(12, 2) NOT NULL,
    location VARCHAR(255) NOT NULL,
    first_seen_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    sold_at TIMESTAMPTZ NULL,
    is_ghost BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT uq_listings_portal_external_id
      UNIQUE (portal, external_id),

    CONSTRAINT chk_listings_status
      CHECK (status IN ('ACTIVE', 'SOLD')),

    CONSTRAINT chk_listings_price
      CHECK (price >= 0),

    CONSTRAINT chk_listings_dates
      CHECK (last_seen_at >= first_seen_at),

    CONSTRAINT chk_listings_sold_at
      CHECK ((status = 'ACTIVE' AND sold_at IS NULL) OR (status = 'SOLD' AND sold_at IS NOT NULL))
);

-- Usado pelas agregações/análises por modelo e região.
CREATE INDEX idx_listings_normalized_model_location
    ON listings (normalized_model, location);

-- Usado pelos jobs que precisam varrer anúncios ativos.
CREATE INDEX idx_listings_status
    ON listings (status);

-- Análises por localização
CREATE INDEX idx_listings_location
    ON listings (location);

-- Consultas temporais
CREATE INDEX idx_listings_first_seen_at
    ON listings (first_seen_at);

CREATE INDEX idx_listings_last_seen_at
    ON listings (last_seen_at);


-- AGGREGATIONS TABLE


CREATE TABLE model_market_metrics (
    normalized_model VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,

    average_days_on_lot NUMERIC(10, 2),
    active_listings_count INTEGER NOT NULL DEFAULT 0,
    sold_last_7_days INTEGER NOT NULL DEFAULT 0,
    sold_last_30_days INTEGER NOT NULL DEFAULT 0,

    ranking_score NUMERIC(12, 4),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_model_market_metrics
      PRIMARY KEY (normalized_model, location),

    CONSTRAINT chk_model_market_metrics_average_days
      CHECK (average_days_on_lot IS NULL OR average_days_on_lot >= 0),

    CONSTRAINT chk_model_market_metrics_active_count
      CHECK (active_listings_count >= 0),

    CONSTRAINT chk_model_market_metrics_sold_7_days
      CHECK (sold_last_7_days >= 0),

    CONSTRAINT chk_model_market_metrics_sold_30_days
      CHECK (sold_last_30_days >= 0)
);

CREATE INDEX idx_model_market_metrics_ranking_score
    ON model_market_metrics (ranking_score DESC);

-- TABELAS SERÃO ATUALIZADAS CONSTANTEMENTE COM MODELO UPSERT, VERIFICAR COMO FAZER ISSO VIA TRANSAÇÃO ESPECIALIZADA NO TRATAMENTO DE DADOS