-- Limpeza: remove dados e reseta sequences
TRUNCATE TABLE listings RESTART IDENTITY CASCADE;
TRUNCATE TABLE model_market_metrics RESTART IDENTITY CASCADE;
