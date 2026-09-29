-- V1__initial_schema.sql
-- Schema inicial consolidado (antes: V1 migration, V2 vehicle_models/metric fields, V3 listings.city).

CREATE TABLE listings (
    id UUID PRIMARY KEY,

    external_id VARCHAR(100) NOT NULL,
    portal VARCHAR(50) NOT NULL,

    normalized_model VARCHAR(255) NOT NULL,

    price NUMERIC(12, 2) NOT NULL,

    location VARCHAR(255) NOT NULL,

    city VARCHAR(100),

    store VARCHAR(255),
    mileage INTEGER,
    vehicle_year INTEGER,
    original_url TEXT,

    first_seen_at TIMESTAMPTZ NOT NULL,
    last_seen_at TIMESTAMPTZ NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',

    sold_at TIMESTAMPTZ,

    is_ghost BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT uq_listings_portal_external_id
      UNIQUE (portal, external_id),

    CONSTRAINT chk_listings_status
      CHECK (status IN ('ACTIVE', 'SOLD')),

    CONSTRAINT chk_listings_price
      CHECK (price >= 0),

    CONSTRAINT chk_listings_mileage
      CHECK (mileage IS NULL OR mileage >= 0),

    CONSTRAINT chk_listings_vehicle_year
      CHECK (vehicle_year IS NULL OR vehicle_year >= 1900),

    CONSTRAINT chk_listings_dates
      CHECK (last_seen_at >= first_seen_at),

    CONSTRAINT chk_listings_sold_at
      CHECK (
          (status = 'ACTIVE' AND sold_at IS NULL)
              OR
          (status = 'SOLD' AND sold_at IS NOT NULL)
          )
);

CREATE INDEX idx_listings_normalized_model_location
    ON listings (normalized_model, location);

CREATE INDEX idx_listings_model_location_status
    ON listings (normalized_model, location, status);

CREATE INDEX idx_listings_status
    ON listings (status);

CREATE INDEX idx_listings_location
    ON listings (location);

CREATE INDEX idx_listings_location_city
    ON listings (location, city);

CREATE INDEX idx_listings_first_seen_at
    ON listings (first_seen_at);

CREATE INDEX idx_listings_last_seen_at
    ON listings (last_seen_at);


CREATE TABLE model_market_metrics (
    normalized_model VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,

    average_days_on_lot NUMERIC(10, 2),

    active_listings_count INTEGER NOT NULL DEFAULT 0,

    sold_last_7_days INTEGER NOT NULL DEFAULT 0,

    sold_last_30_days INTEGER NOT NULL DEFAULT 0,

    ranking_score NUMERIC(12, 4),

    sample_size INTEGER NOT NULL DEFAULT 0,

    avg_price NUMERIC(12, 2),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_model_market_metrics
      PRIMARY KEY (normalized_model, location),

    CONSTRAINT chk_model_market_metrics_average_days
      CHECK (
          average_days_on_lot IS NULL
              OR average_days_on_lot >= 0
          ),

    CONSTRAINT chk_model_market_metrics_active_count
      CHECK (active_listings_count >= 0),

    CONSTRAINT chk_model_market_metrics_sold_7_days
      CHECK (sold_last_7_days >= 0),

    CONSTRAINT chk_model_market_metrics_sold_30_days
      CHECK (sold_last_30_days >= 0)
);

CREATE INDEX idx_model_market_metrics_location_avg_days
    ON model_market_metrics (
        location,
        average_days_on_lot
    );

CREATE INDEX idx_model_market_metrics_ranking_score
    ON model_market_metrics (ranking_score DESC);


CREATE TABLE users (
    id UUID PRIMARY KEY,

    email VARCHAR(255) NOT NULL,

    password_hash VARCHAR(255) NOT NULL,

    role VARCHAR(50) NOT NULL,

    CONSTRAINT uq_users_email
       UNIQUE (email),

    CONSTRAINT chk_users_role
       CHECK (role IN ('USER', 'ADMIN'))
);

CREATE INDEX idx_users_email
    ON users (email);


COMMENT ON COLUMN listings.city IS
    'Cidade do anunciante (ex: "São Paulo", "Campinas"). Extraída do campo city do payload do Scraper.';

COMMENT ON COLUMN model_market_metrics.sample_size IS
    'Quantidade de anúncios SOLD que entraram no cálculo do average_days_on_lot no período.';

COMMENT ON COLUMN model_market_metrics.avg_price IS
    'Preço médio dos anúncios SOLD que compõem as métricas do período.';


-- Catálogo de referência para o VehicleNormalizer
CREATE TABLE vehicle_models (
    id         SERIAL PRIMARY KEY,
    brand      VARCHAR(100) NOT NULL,
    model      VARCHAR(255) NOT NULL,
    normalized VARCHAR(255) NOT NULL GENERATED ALWAYS AS (brand || ' ' || model) STORED,

    CONSTRAINT uq_vehicle_models_brand_model UNIQUE (brand, model)
);

CREATE INDEX idx_vehicle_models_normalized ON vehicle_models (normalized);

-- Seed: top modelos do mercado de seminovos BR
-- Fonte de referência: FIPE / portais OLX e Webmotors
INSERT INTO vehicle_models (brand, model) VALUES
    -- Fiat
    ('FIAT', 'ARGO'),
    ('FIAT', 'CRONOS'),
    ('FIAT', 'FASTBACK'),
    ('FIAT', 'MOBI'),
    ('FIAT', 'PULSE'),
    ('FIAT', 'STRADA'),
    ('FIAT', 'TORO'),
    -- Chevrolet
    ('CHEVROLET', 'COBALT'),
    ('CHEVROLET', 'MONTANA'),
    ('CHEVROLET', 'ONIX'),
    ('CHEVROLET', 'ONIX PLUS'),
    ('CHEVROLET', 'S10'),
    ('CHEVROLET', 'SPIN'),
    ('CHEVROLET', 'TRACKER'),
    ('CHEVROLET', 'TRAILBLAZER'),
    ('CHEVROLET', 'TRAX'),
    -- Volkswagen
    ('VOLKSWAGEN', 'AMAROK'),
    ('VOLKSWAGEN', 'GOLF'),
    ('VOLKSWAGEN', 'GOL'),
    ('VOLKSWAGEN', 'JETTA'),
    ('VOLKSWAGEN', 'NIVUS'),
    ('VOLKSWAGEN', 'POLO'),
    ('VOLKSWAGEN', 'SAVEIRO'),
    ('VOLKSWAGEN', 'T-CROSS'),
    ('VOLKSWAGEN', 'TAOS'),
    ('VOLKSWAGEN', 'TIGUAN'),
    ('VOLKSWAGEN', 'VIRTUS'),
    -- Hyundai
    ('HYUNDAI', 'CRETA'),
    ('HYUNDAI', 'HB20'),
    ('HYUNDAI', 'HB20S'),
    ('HYUNDAI', 'TUCSON'),
    -- Toyota
    ('TOYOTA', 'COROLLA'),
    ('TOYOTA', 'COROLLA CROSS'),
    ('TOYOTA', 'HILUX'),
    ('TOYOTA', 'YARIS'),
    -- Honda
    ('HONDA', 'CITY'),
    ('HONDA', 'CIVIC'),
    ('HONDA', 'HR-V'),
    ('HONDA', 'WR-V'),
    -- Renault
    ('RENAULT', 'DUSTER'),
    ('RENAULT', 'KARDIAN'),
    ('RENAULT', 'KWID'),
    ('RENAULT', 'LOGAN'),
    ('RENAULT', 'OROCH'),
    ('RENAULT', 'SANDERO'),
    -- Jeep
    ('JEEP', 'COMMANDER'),
    ('JEEP', 'COMPASS'),
    ('JEEP', 'RENEGADE'),
    -- Nissan
    ('NISSAN', 'FRONTIER'),
    ('NISSAN', 'KICKS'),
    ('NISSAN', 'VERSA'),
    -- Ford
    ('FORD', 'BRONCO SPORT'),
    ('FORD', 'MAVERICK'),
    ('FORD', 'RANGER'),
    ('FORD', 'TERRITORY'),
    -- Mitsubishi
    ('MITSUBISHI', 'ECLIPSE CROSS'),
    ('MITSUBISHI', 'OUTLANDER'),
    ('MITSUBISHI', 'PAJERO'),
    ('MITSUBISHI', 'PAJERO SPORT'),
    -- RAM
    ('RAM', 'RAMPAGE'),
    -- Peugeot / Citroën
    ('PEUGEOT', '208'),
    ('PEUGEOT', '2008'),
    ('PEUGEOT', '3008'),
    ('CITROEN', 'C3'),
    ('CITROEN', 'C4 CACTUS'),
    -- Premium
    ('BMW', '320I'),
    ('BMW', 'X1'),
    ('AUDI', 'A3'),
    ('AUDI', 'Q3'),
    ('MERCEDES-BENZ', 'C180'),
    ('MERCEDES-BENZ', 'GLA'),
    ('VOLVO', 'XC40'),
    ('VOLVO', 'XC60'),
    -- Chinesas / Novas entrantes
    ('BYD', 'DOLPHIN'),
    ('BYD', 'KING'),
    ('BYD', 'SEAL'),
    ('BYD', 'SONG PLUS'),
    ('CAOA CHERY', 'TIGGO 5X'),
    ('CAOA CHERY', 'TIGGO 7'),
    ('CAOA CHERY', 'TIGGO 8'),
    ('GWM', 'HAVAL H6'),
    ('GWM', 'ORA 03'),
    -- Kia / Subaru / Suzuki
    ('KIA', 'SPORTAGE'),
    ('KIA', 'STINGER'),
    ('SUBARU', 'FORESTER'),
    ('SUZUKI', 'JIMNY');
