-- ============================================================
-- GiroRápido — Carga de Dados Mock Completa (seed.sql)
-- ============================================================
-- Nota: vehicle_models é populado pela migration V2 (Flyway).
-- Este seed lida apenas com dados transacionais de teste.
-- Executar apenas APÓS as migrations estarem aplicadas.

TRUNCATE TABLE listings, model_market_metrics, users RESTART IDENTITY CASCADE;


-- 1. Usuários de teste (Senha: admin1234)
INSERT INTO users (id, email, password_hash, role) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'admin@girorapido.com', '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'ADMIN'),
    ('a0000000-0000-0000-0000-000000000002', 'user@girorapido.com',  '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'USER');

-- 2. Anúncios gerados (listings) — o Worker (GiroEngineJob) calcula model_market_metrics a partir deles
--    2 min após subir e depois a cada 30 min. Nenhuma métrica é inserida diretamente.
--    Por modelo: `ativos` anúncios ACTIVE, `vendas_30d` SOLD nos últimos 30 dias (dos quais `vendas_7d`
--    nos últimos 7) com tempo de pátio em torno de `dias`, e 2 vendas antigas (60+ dias, 150 dias de
--    pátio) que NÃO devem afetar o giro — servem para conferir a janela móvel.
CREATE TEMP TABLE seed_models (model TEXT, loc TEXT, dias NUMERIC, ativos INT, vendas_7d INT, vendas_30d INT, preco NUMERIC);
INSERT INTO seed_models VALUES
    ('FIAT STRADA'         , 'SP',  9.80,  75,  22,  85,   92000.00),
    ('CHEVROLET ONIX'      , 'SP', 11.20,  92,  28,  98,   72500.00),
    ('HYUNDAI HB20'        , 'SP', 12.50,  84,  21,  79,   74000.00),
    ('VOLKSWAGEN POLO'     , 'SP', 13.90,  68,  18,  65,   86000.00),
    ('FIAT MOBI'           , 'SP', 14.20,  55,  14,  52,   56000.00),
    ('RENAULT KWID'        , 'SP', 14.80,  48,  12,  44,   52000.00),
    ('VOLKSWAGEN GOL'      , 'SP', 15.10,  62,  15,  59,   54000.00),
    ('CHEVROLET TRACKER'   , 'SP', 16.30,  51,  13,  49,  112000.00),
    ('HYUNDAI CRETA'       , 'SP', 17.00,  59,  14,  54,  118000.00),
    ('VOLKSWAGEN T-CROSS'  , 'SP', 17.80,  63,  16,  58,  124000.00),
    ('JEEP COMPASS'        , 'SP', 18.50,  47,  11,  43,  152000.00),
    ('JEEP RENEGADE'       , 'SP', 19.10,  43,  10,  39,  104000.00),
    ('TOYOTA COROLLA CROSS', 'SP', 19.70,  38,   9,  35,  168000.00),
    ('HONDA HR-V'          , 'SP', 20.20,  41,   9,  37,  142000.00),
    ('NISSAN KICKS'        , 'SP', 20.90,  36,   8,  32,  106000.00),
    ('FIAT PULSE'          , 'SP', 21.40,  39,   8,  33,   98000.00),
    ('FIAT FASTBACK'       , 'SP', 22.00,  33,   7,  29,  128000.00),
    ('HONDA CIVIC'         , 'SP', 22.80,  35,   7,  28,  120000.00),
    ('TOYOTA COROLLA'      , 'SP', 23.50,  42,   9,  34,  130000.00),
    ('FIAT TORO'           , 'SP', 24.10,  45,   8,  36,  138000.00),
    ('TOYOTA HILUX'        , 'SP', 24.90,  52,  11,  41,  245000.00),
    ('CHEVROLET S10'       , 'SP', 25.60,  37,   7,  28,  210000.00),
    ('FORD RANGER'         , 'SP', 26.20,  31,   6,  24,  235000.00),
    ('VOLKSWAGEN NIVUS'    , 'SP', 26.80,  40,   8,  31,  115000.00),
    ('PEUGEOT 208'         , 'SP', 27.50,  28,   5,  21,   79000.00),
    ('CITROEN C3'          , 'SP', 28.10,  25,   4,  18,   68000.00),
    ('RENAULT DUSTER'      , 'SP', 29.00,  29,   5,  20,   95000.00),
    ('CHEVROLET SPIN'      , 'SP', 29.80,  24,   4,  17,   88000.00),
    ('TOYOTA YARIS'        , 'SP', 30.50,  27,   5,  19,   89000.00),
    ('HONDA CITY'          , 'SP', 31.20,  30,   5,  21,   99000.00),
    ('HYUNDAI TUCSON'      , 'SP', 32.00,  19,   3,  13,   82000.00),
    ('MITSUBISHI ECLIPSE CROSS', 'SP', 33.10,  16,   2,  10,  148000.00),
    ('CHEVROLET MONTANA'   , 'SP', 33.90,  22,   3,  14,  110000.00),
    ('VOLKSWAGEN SAVEIRO'  , 'SP', 34.50,  31,   5,  19,   78000.00),
    ('RENAULT OROCH'       , 'SP', 35.80,  18,   2,  11,   94000.00),
    ('BMW 320I'            , 'SP', 36.50,  26,   4,  15,  285000.00),
    ('AUDI A3'             , 'SP', 37.80,  20,   3,  12,  220000.00),
    ('MERCEDES-BENZ C180'  , 'SP', 38.90,  17,   2,   9,  195000.00),
    ('VOLVO XC60'          , 'SP', 39.50,  15,   2,   8,  310000.00),
    ('CAOA CHERY TIGGO 5X' , 'SP', 40.20,  23,   3,  12,  114000.00),
    ('CAOA CHERY TIGGO 7'  , 'SP', 41.00,  19,   2,   9,  139000.00),
    ('CAOA CHERY TIGGO 8'  , 'SP', 42.50,  14,   1,   6,  179000.00),
    ('RAM RAMPAGE'         , 'SP', 43.80,  21,   2,   9,  239000.00),
    ('BYD SONG PLUS'       , 'SP', 44.50,  25,   3,  11,  229000.00),
    ('BYD DOLPHIN'         , 'SP', 45.20,  32,   4,  14,  149000.00),
    ('GWM HAVAL H6'        , 'SP', 46.00,  22,   2,   9,  214000.00),
    ('KIA SPORTAGE'        , 'SP', 48.00,  12,   1,   5,  175000.00),
    ('SUBARU FORESTER'     , 'SP', 52.00,   8,   1,   3,  125000.00),
    ('MITSUBISHI PAJERO'   , 'SP', 55.00,  11,   1,   4,  260000.00),
    ('SUZUKI JIMNY'        , 'SP', 58.00,   9,   1,   3,  145000.00),
    ('FIAT STRADA'         , 'RJ', 10.50,  42,  14,  48,   91000.00),
    ('CHEVROLET ONIX'      , 'RJ', 12.00,  51,  16,  55,   71500.00),
    ('HYUNDAI HB20'        , 'RJ', 13.20,  46,  13,  44,   73000.00),
    ('VOLKSWAGEN POLO'     , 'RJ', 15.00,  38,  10,  35,   85000.00),
    ('RENAULT KWID'        , 'RJ', 15.80,  30,   8,  28,   51000.00),
    ('HONDA HR-V'          , 'RJ', 18.00,  25,   6,  21,  140000.00),
    ('JEEP COMPASS'        , 'RJ', 19.50,  29,   7,  24,  150000.00),
    ('VOLKSWAGEN T-CROSS'  , 'RJ', 20.10,  31,   7,  25,  122000.00),
    ('HONDA CIVIC'         , 'RJ', 21.50,  22,   5,  17,  118000.00),
    ('TOYOTA COROLLA'      , 'RJ', 22.80,  26,   6,  20,  129000.00),
    ('FIAT TORO'           , 'RJ', 24.00,  28,   5,  19,  136000.00),
    ('TOYOTA HILUX'        , 'RJ', 25.50,  30,   6,  22,  242000.00),
    ('NISSAN KICKS'        , 'RJ', 26.20,  20,   4,  15,  105000.00),
    ('CHEVROLET TRACKER'   , 'RJ', 27.00,  24,   4,  16,  111000.00),
    ('HYUNDAI CRETA'       , 'RJ', 28.50,  27,   5,  18,  116000.00);

-- Ativos
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, city, store, mileage, vehicle_year,
                      original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost)
SELECT gen_random_uuid(), 'SEED-A-' || m.loc || '-' || m.model || '-' || i, 'Seed', m.model,
       ROUND(m.preco * (0.90 + (i % 5) * 0.05), 2), m.loc,
       CASE m.loc WHEN 'SP' THEN (ARRAY['São Paulo', 'Campinas', 'Santos', 'Ribeirão Preto'])[1 + i % 4]
                  ELSE (ARRAY['Rio de Janeiro', 'Niterói'])[1 + i % 2] END,
       'Loja Seed ' || (i % 10), 15000 + (i % 8) * 9000, 2017 + (i % 8), NULL,
       NOW() - make_interval(days => 1 + (i % 40)), NOW(), 'ACTIVE', NULL, FALSE
  FROM seed_models m, generate_series(1, m.ativos) AS i;

-- Vendidos na janela: os `vendas_7d` primeiros saem nos últimos 7 dias, o resto entre 8 e 29 dias atrás.
-- Tempo de pátio = dias + (i % 5 - 2), média ≈ dias.
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, city, store, mileage, vehicle_year,
                      original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost)
SELECT gen_random_uuid(), 'SEED-S-' || m.loc || '-' || m.model || '-' || i, 'Seed', m.model,
       ROUND(m.preco * (0.90 + (i % 5) * 0.05), 2), m.loc,
       CASE m.loc WHEN 'SP' THEN (ARRAY['São Paulo', 'Campinas', 'Santos', 'Ribeirão Preto'])[1 + i % 4]
                  ELSE (ARRAY['Rio de Janeiro', 'Niterói'])[1 + i % 2] END,
       'Loja Seed ' || (i % 10), 15000 + (i % 8) * 9000, 2017 + (i % 8), NULL,
       v.sold_at - make_interval(secs => GREATEST(m.dias + (i % 5) - 2, 0.5) * 86400), v.sold_at, 'SOLD', v.sold_at, FALSE
  FROM seed_models m, generate_series(1, m.vendas_30d) AS i,
       LATERAL (SELECT NOW() - CASE WHEN i <= m.vendas_7d THEN make_interval(hours => 2 + (i * 29) % 160)
                                    ELSE make_interval(days => 8 + (i % 22)) END AS sold_at) v;

-- Vendas antigas (fora da janela de 30 dias)
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, city, store, mileage, vehicle_year,
                      original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost)
SELECT gen_random_uuid(), 'SEED-OLD-' || m.loc || '-' || m.model || '-' || i, 'Seed', m.model, m.preco, m.loc,
       NULL, 'Loja Seed', 80000, 2016, NULL,
       NOW() - make_interval(days => 60 + i * 30 + 150), NOW() - make_interval(days => 60 + i * 30),
       'SOLD', NOW() - make_interval(days => 60 + i * 30), FALSE
  FROM seed_models m, generate_series(1, 2) AS i;

-- 3. Anúncios Ativos para consulta de detalhes (listings)
-- HONDA CIVIC em SP
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, store, mileage, vehicle_year, original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000001', 'WM-CIV-01', 'Webmotors', 'HONDA CIVIC', 109000.00, 'SP', 'Particular - Zona Sul',      58000, 2020, 'https://www.webmotors.com.br/comprar/honda/civic/1', NOW() - INTERVAL '8 days',  NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000002', 'WM-CIV-02', 'Webmotors', 'HONDA CIVIC', 115900.00, 'SP', 'Daitan Honda Ibirapuera', 42000, 2021, 'https://www.webmotors.com.br/comprar/honda/civic/2', NOW() - INTERVAL '15 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000003', 'WM-CIV-03', 'Webmotors', 'HONDA CIVIC', 118500.00, 'SP', 'Honda Flora Morumbi',        48000, 2021, 'https://www.webmotors.com.br/comprar/honda/civic/3', NOW() - INTERVAL '18 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000004', 'WM-CIV-04', 'Webmotors', 'HONDA CIVIC', 122000.00, 'SP', 'Auto Shopping Cristal',   35000, 2021, 'https://www.webmotors.com.br/comprar/honda/civic/4', NOW() - INTERVAL '12 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000005', 'WM-CIV-05', 'Webmotors', 'HONDA CIVIC', 135000.00, 'SP', 'SMotors Veículos Premium',   22000, 2022, 'https://www.webmotors.com.br/comprar/honda/civic/5', NOW() - INTERVAL '5 days',  NOW(), 'ACTIVE', NULL, FALSE);

-- TOYOTA COROLLA em SP
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, store, mileage, vehicle_year, original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000010', 'WM-COR-01', 'Webmotors', 'TOYOTA COROLLA', 121500.00, 'SP', 'Collection Motors',        50000, 2021, 'https://www.webmotors.com.br/comprar/toyota/corolla/1', NOW() - INTERVAL '9 days',  NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000011', 'WM-COR-02', 'Webmotors', 'TOYOTA COROLLA', 128000.00, 'SP', 'Tsusho Toyota',            38000, 2022, 'https://www.webmotors.com.br/comprar/toyota/corolla/2', NOW() - INTERVAL '14 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000012', 'WM-COR-03', 'Webmotors', 'TOYOTA COROLLA', 139900.00, 'SP', 'Grand Brasil Toyota',      19000, 2023, 'https://www.webmotors.com.br/comprar/toyota/corolla/3', NOW() - INTERVAL '6 days',  NOW(), 'ACTIVE', NULL, FALSE);

-- CHEVROLET ONIX em SP
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, store, mileage, vehicle_year, original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000020', 'WM-ONX-01', 'Webmotors', 'CHEVROLET ONIX', 69500.00, 'SP', 'Carrera Chevrolet',         47000, 2021, 'https://www.webmotors.com.br/comprar/chevrolet/onix/1', NOW() - INTERVAL '7 days',  NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000021', 'WM-ONX-02', 'Webmotors', 'CHEVROLET ONIX', 74900.00, 'SP', 'Vigorito Santo André',      33000, 2022, 'https://www.webmotors.com.br/comprar/chevrolet/onix/2', NOW() - INTERVAL '10 days', NOW(), 'ACTIVE', NULL, FALSE);

-- FIAT STRADA em SP
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, store, mileage, vehicle_year, original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000030', 'WM-STR-01', 'Webmotors', 'FIAT STRADA', 89900.00, 'SP', 'Sinal Fiat Mooca',             29000, 2022, 'https://www.webmotors.com.br/comprar/fiat/strada/1', NOW() - INTERVAL '6 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000031', 'WM-STR-02', 'Webmotors', 'FIAT STRADA', 96000.00, 'SP', 'Veneza Veículos',              18000, 2023, 'https://www.webmotors.com.br/comprar/fiat/strada/2', NOW() - INTERVAL '4 days', NOW(), 'ACTIVE', NULL, FALSE);

-- JEEP COMPASS em SP
INSERT INTO listings (id, external_id, portal, normalized_model, price, location, store, mileage, vehicle_year, original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000040', 'WM-COM-01', 'Webmotors', 'JEEP COMPASS', 145000.00, 'SP', 'Dahruj Jeep',               32000, 2021, 'https://www.webmotors.com.br/comprar/jeep/compass/1', NOW() - INTERVAL '11 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000041', 'WM-COM-02', 'Webmotors', 'JEEP COMPASS', 158000.00, 'SP', 'Sinal Jeep Campinas',        21000, 2022, 'https://www.webmotors.com.br/comprar/jeep/compass/2', NOW() - INTERVAL '5 days',  NOW(), 'ACTIVE', NULL, FALSE);
