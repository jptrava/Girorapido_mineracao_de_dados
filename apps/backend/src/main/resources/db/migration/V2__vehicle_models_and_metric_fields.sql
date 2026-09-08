-- V2__vehicle_models_and_metric_fields.sql
-- Adiciona:
--   1. Tabela vehicle_models — catálogo de referência para o VehicleNormalizer
--   2. Colunas sample_size e avg_price em model_market_metrics — exibidas no dashboard

-- ============================================================
-- 1. Catálogo de modelos de veículos
-- ============================================================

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


-- ============================================================
-- 2. Campos de métricas que faltam em model_market_metrics
-- ============================================================

ALTER TABLE model_market_metrics
    ADD COLUMN IF NOT EXISTS sample_size INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS avg_price   NUMERIC(12, 2);

COMMENT ON COLUMN model_market_metrics.sample_size IS
    'Quantidade de anúncios SOLD que entraram no cálculo do average_days_on_lot no período.';

COMMENT ON COLUMN model_market_metrics.avg_price IS
    'Preço médio dos anúncios SOLD que compõem as métricas do período.';
