-- Limpeza: remove dados e reseta sequences (listing_price_history cai junto via CASCADE)
TRUNCATE TABLE listings, model_market_metrics, vehicle_models RESTART IDENTITY CASCADE;
