-- Schema SQLite do GiroRápido (adaptado do modelo PostgreSQL original)

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('USER', 'ADMIN')),
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS subscriptions (
    id                 TEXT PRIMARY KEY,
    user_id            TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    status             TEXT NOT NULL,
    plan               TEXT NOT NULL DEFAULT 'ULTIMATE',
    current_period_end TEXT,
    source             TEXT NOT NULL DEFAULT 'LOCAL'
);

CREATE TABLE IF NOT EXISTS vehicle_models (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    brand      TEXT NOT NULL,
    model      TEXT NOT NULL,
    normalized TEXT NOT NULL,
    created_at TEXT NOT NULL,
    UNIQUE (brand, model)
);

CREATE TABLE IF NOT EXISTS listings (
    id               TEXT PRIMARY KEY,
    portal           TEXT NOT NULL,
    external_id      TEXT NOT NULL,
    brand            TEXT,
    model            TEXT,
    normalized_model TEXT NOT NULL,
    raw_model        TEXT,
    vehicle_year     INTEGER,
    version          TEXT,
    engine           TEXT,
    transmission     TEXT,
    state            TEXT NOT NULL,
    city             TEXT,
    price            REAL NOT NULL,
    mileage          INTEGER,
    store            TEXT,
    original_url     TEXT,
    published_at     TEXT,
    first_seen_at    TEXT NOT NULL,
    last_seen_at     TEXT NOT NULL,
    status           TEXT NOT NULL CHECK (status IN ('ACTIVE', 'SOLD')),
    sold_at          TEXT,
    is_ghost         INTEGER NOT NULL DEFAULT 0,
    fipe_percent     INTEGER,
    color            TEXT,
    is_auction       INTEGER NOT NULL DEFAULT 0,
    UNIQUE (portal, external_id)
);

CREATE INDEX IF NOT EXISTS idx_listings_status_state ON listings (status, state);
CREATE INDEX IF NOT EXISTS idx_listings_model_year_place ON listings (normalized_model, vehicle_year, state, city);

CREATE TABLE IF NOT EXISTS listing_price_history (
    listing_id  TEXT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    price       REAL NOT NULL,
    observed_at TEXT NOT NULL,
    PRIMARY KEY (listing_id, observed_at)
);

CREATE TABLE IF NOT EXISTS model_market_metrics (
    normalized_model      TEXT NOT NULL,
    vehicle_year          INTEGER NOT NULL,
    state                 TEXT NOT NULL,
    city                  TEXT NOT NULL DEFAULT '',
    period_days           INTEGER NOT NULL CHECK (period_days IN (7, 30)),
    brand                 TEXT NOT NULL,
    active_count          INTEGER NOT NULL DEFAULT 0,
    new_count             INTEGER NOT NULL DEFAULT 0,
    sold_count            INTEGER NOT NULL DEFAULT 0,
    avg_days_on_lot       REAL,
    median_days_on_lot    REAL,
    median_stock_age_days REAL,
    avg_price_active      REAL,
    median_price_active   REAL,
    avg_price_sold        REAL,
    median_price_sold     REAL,
    ranking_score         REAL NOT NULL DEFAULT 0,
    updated_at            TEXT NOT NULL,
    PRIMARY KEY (normalized_model, vehicle_year, state, city, period_days)
);

CREATE INDEX IF NOT EXISTS idx_mmm_place_period_score
    ON model_market_metrics (state, city, period_days, ranking_score DESC);

CREATE TABLE IF NOT EXISTS private_targets (
    state            TEXT NOT NULL,
    normalized_model TEXT NOT NULL,
    vehicle_year     INTEGER NOT NULL,
    rank             INTEGER NOT NULL,
    selected_at      TEXT NOT NULL,
    PRIMARY KEY (state, normalized_model, vehicle_year)
);

CREATE TABLE IF NOT EXISTS private_listings (
    id                TEXT PRIMARY KEY,
    external_id       TEXT NOT NULL UNIQUE,
    brand             TEXT NOT NULL,
    normalized_model  TEXT NOT NULL,
    vehicle_year      INTEGER NOT NULL,
    version           TEXT,
    engine            TEXT,
    transmission      TEXT,
    state             TEXT NOT NULL,
    city              TEXT,
    neighborhood      TEXT,
    price             REAL NOT NULL,
    old_price         REAL,
    mileage           INTEGER,
    original_url      TEXT NOT NULL,
    published_at      TEXT,
    first_seen_at     TEXT NOT NULL,
    last_seen_at      TEXT NOT NULL,
    status            TEXT NOT NULL DEFAULT 'ACTIVE',
    removed_at        TEXT,
    reference_price   REAL,
    reference_count   INTEGER,
    reference_mileage INTEGER,
    color             TEXT,
    has_auction       INTEGER NOT NULL DEFAULT 0,
    is_settled        INTEGER NOT NULL DEFAULT 1
);
