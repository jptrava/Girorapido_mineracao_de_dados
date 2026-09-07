CREATE TABLE listings (
    id UUID PRIMARY KEY,

    external_id VARCHAR(100) NOT NULL,
    portal VARCHAR(50) NOT NULL,

    normalized_model VARCHAR(255) NOT NULL,

    price NUMERIC(12, 2) NOT NULL,

    location VARCHAR(255) NOT NULL,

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