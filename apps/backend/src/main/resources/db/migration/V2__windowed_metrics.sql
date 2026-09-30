-- V2__windowed_metrics.sql
-- Métricas de giro por janela móvel (7d e 30d): vendas antigas deixam de afetar a média.
-- Os valores antigos são sobrescritos na próxima rodada do GiroEngineJob (cron de 30 min).

ALTER TABLE model_market_metrics RENAME COLUMN average_days_on_lot TO average_days_on_lot_30d;
ALTER TABLE model_market_metrics RENAME COLUMN ranking_score TO ranking_score_30d;

ALTER TABLE model_market_metrics
    ADD COLUMN average_days_on_lot_7d NUMERIC(10, 2),
    ADD COLUMN ranking_score_7d NUMERIC(12, 4),
    ADD CONSTRAINT chk_model_market_metrics_average_days_7d
        CHECK (average_days_on_lot_7d IS NULL OR average_days_on_lot_7d >= 0);

-- Era o total histórico de vendas usadas na média; agora é sold_last_30_days.
ALTER TABLE model_market_metrics DROP COLUMN sample_size;
