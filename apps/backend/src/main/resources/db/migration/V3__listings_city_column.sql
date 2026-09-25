-- V3__listings_city_column.sql
-- Adiciona a coluna city na tabela listings para armazenar a cidade do anunciante,
-- permitindo filtros server-side por cidade nos endpoints de ranking.

ALTER TABLE listings
    ADD COLUMN IF NOT EXISTS city VARCHAR(100);

COMMENT ON COLUMN listings.city IS
    'Cidade do anunciante (ex: "São Paulo", "Campinas"). Extraída do campo city do payload do Scraper.';

-- Índice composto (location, city) para suportar queries filtradas por estado + cidade com performance.
CREATE INDEX IF NOT EXISTS idx_listings_location_city
    ON listings (location, city);
