-- ============================================================
-- GiroRápido — Carga de Dados Mock Completa (seed.sql)
-- ============================================================
-- Nota: vehicle_models é populado pela migration (Flyway).
-- Este seed lida apenas com dados transacionais de teste.
-- Executar apenas APÓS as migrations estarem aplicadas.
--
-- Estrutura:
-- 1. Limpeza das tabelas
-- 2. Inserção de usuários
-- 3. Geração de listings (ACTIVE, SOLD 30d, SOLD old) com bom volume
-- 4. Inserção de exemplos específicos para consulta de detalhes

-- 1. LIMPEZA: Remove dados existentes e reseta sequências
TRUNCATE TABLE listings, model_market_metrics, users RESTART IDENTITY CASCADE;


-- 2. USUÁRIOS DE TESTE (Senha: admin1234)
INSERT INTO users (id, email, password_hash, role) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'admin@girorapido.com', '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'ADMIN'),
    ('a0000000-0000-0000-0000-000000000002', 'user@girorapido.com',  '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'USER');

-- 3. GERAÇÃO DE LISTINGS
--    O Worker calcula model_market_metrics a partir dos listings após deployment.
--    Estrutura por modelo/localidade:
--    - `ativos`: anúncios ACTIVE
--    - `vendas_7d`: SOLD últimos 7 dias com pátio em torno de `dias`
--    - `vendas_30d`: SOLD últimos 30 dias
--    - `dias`: tempo médio estimado de pátio
--    - `preco`: preço de referência
--    - 2 vendas antigas (60+ dias) para validar janela móvel

CREATE TEMP TABLE seed_models (
    model TEXT,
    loc TEXT,
    estado VARCHAR(2),
    dias NUMERIC,
    ativos INT,
    vendas_7d INT,
    vendas_30d INT,
    preco NUMERIC
);

INSERT INTO seed_models VALUES
    -- São Paulo — alta concentração (aumentado 3x vendas)
    ('FIAT STRADA',          'SP', 'SP',  9.80,  95,  85,  310,  92000.00),
    ('CHEVROLET ONIX',       'SP', 'SP', 11.20, 118, 105,  385,  72500.00),
    ('HYUNDAI HB20',         'SP', 'SP', 12.50, 108,  82,  305,  74000.00),
    ('VOLKSWAGEN POLO',      'SP', 'SP', 13.90,  87,  68,  250,  86000.00),
    ('FIAT MOBI',            'SP', 'SP', 14.20,  71,  54,  205,  56000.00),
    ('RENAULT KWID',         'SP', 'SP', 14.80,  62,  45,  170,  52000.00),
    ('VOLKSWAGEN GOL',       'SP', 'SP', 15.10,  80,  57,  230,  54000.00),
    ('CHEVROLET TRACKER',    'SP', 'SP', 16.30,  66,  52,  190,  112000.00),
    ('HYUNDAI CRETA',        'SP', 'SP', 17.00,  76,  54,  210,  118000.00),
    ('VOLKSWAGEN T-CROSS',   'SP', 'SP', 17.80,  81,  60,  225,  124000.00),
    ('JEEP COMPASS',         'SP', 'SP', 18.50,  61,  42,  165,  152000.00),
    ('JEEP RENEGADE',        'SP', 'SP', 19.10,  55,  39,  150,  104000.00),
    ('TOYOTA COROLLA CROSS', 'SP', 'SP', 19.70,  49,  33,  135,  168000.00),
    ('HONDA HR-V',           'SP', 'SP', 20.20,  53,  36,  140,  142000.00),
    ('NISSAN KICKS',         'SP', 'SP', 20.90,  47,  30,  125,  106000.00),
    ('FIAT PULSE',           'SP', 'SP', 21.40,  50,  33,  125,   98000.00),
    ('HONDA CIVIC',          'SP', 'SP', 22.80,  45,  27,  110,  120000.00),
    ('TOYOTA COROLLA',       'SP', 'SP', 23.50,  54,  36,  130,  130000.00),
    ('FIAT TORO',            'SP', 'SP', 24.10,  58,  39,  140,  138000.00),
    ('TOYOTA HILUX',         'SP', 'SP', 24.90,  67,  42,  160,  245000.00),
    ('CHEVROLET S10',        'SP', 'SP', 25.60,  48,  30,  110,  210000.00),
    ('FORD RANGER',          'SP', 'SP', 26.20,  40,  24,   95,  235000.00),
    ('VOLKSWAGEN NIVUS',     'SP', 'SP', 26.80,  52,  33,  120,  115000.00),
    ('PEUGEOT 208',          'SP', 'SP', 27.50,  36,  18,   80,   79000.00),
    ('CITROEN C3',           'SP', 'SP', 28.10,  32,  15,   70,   68000.00),
    ('RENAULT DUSTER',       'SP', 'SP', 29.00,  37,  18,   75,   95000.00),
    ('CHEVROLET SPIN',       'SP', 'SP', 29.80,  31,  15,   65,   88000.00),
    ('TOYOTA YARIS',         'SP', 'SP', 30.50,  35,  18,   70,   89000.00),
    ('HONDA CITY',           'SP', 'SP', 31.20,  39,  21,   80,   99000.00),
    ('HYUNDAI TUCSON',       'SP', 'SP', 32.00,  25,  12,   50,   82000.00),
    ('CHEVROLET MONTANA',    'SP', 'SP', 33.90,  28,  12,   55,  110000.00),
    ('VOLKSWAGEN SAVEIRO',   'SP', 'SP', 34.50,  40,  21,   75,   78000.00),
    ('BMW 320I',             'SP', 'SP', 36.50,  33,  15,   60,  285000.00),
    ('AUDI A3',              'SP', 'SP', 37.80,  26,  12,   45,  220000.00),
    ('MERCEDES-BENZ C180',   'SP', 'SP', 38.90,  22,   9,   35,  195000.00),
    ('VOLVO XC60',           'SP', 'SP', 39.50,  19,   9,   30,  310000.00),
    ('BYD SONG PLUS',        'SP', 'SP', 44.50,  32,  15,   45,  229000.00),
    ('BYD DOLPHIN',          'SP', 'SP', 45.20,  41,  18,   55,  149000.00),
    ('GWM HAVAL H6',         'SP', 'SP', 46.00,  28,  12,   35,  214000.00),
    ('KIA SPORTAGE',         'SP', 'SP', 48.00,  16,   6,   20,  175000.00),
    -- Rio de Janeiro (aumentado 2.5x)
    ('FIAT STRADA',          'RJ', 'RJ', 10.50,  55,  45,  155,   91000.00),
    ('CHEVROLET ONIX',       'RJ', 'RJ', 12.00,  66,  52,  180,   71500.00),
    ('HYUNDAI HB20',         'RJ', 'RJ', 13.20,  59,  42,  140,   73000.00),
    ('VOLKSWAGEN POLO',      'RJ', 'RJ', 15.00,  49,  32,  112,   85000.00),
    ('RENAULT KWID',         'RJ', 'RJ', 15.80,  39,  25,   90,   51000.00),
    ('HONDA HR-V',           'RJ', 'RJ', 18.00,  32,  20,   67,  140000.00),
    ('JEEP COMPASS',         'RJ', 'RJ', 19.50,  37,  22,   77,  150000.00),
    ('VOLKSWAGEN T-CROSS',   'RJ', 'RJ', 20.10,  40,  25,   80,  122000.00),
    ('HONDA CIVIC',          'RJ', 'RJ', 21.50,  28,  15,   52,  118000.00),
    ('TOYOTA COROLLA',       'RJ', 'RJ', 22.80,  33,  20,   62,  129000.00),
    ('FIAT TORO',            'RJ', 'RJ', 24.00,  36,  24,   72,  136000.00),
    ('TOYOTA HILUX',         'RJ', 'RJ', 25.50,  38,  24,   84,  242000.00),
    ('NISSAN KICKS',         'RJ', 'RJ', 26.20,  25,  15,   57,  105000.00),
    ('CHEVROLET TRACKER',    'RJ', 'RJ', 27.00,  31,  18,   63,  111000.00),
    ('HYUNDAI CRETA',        'RJ', 'RJ', 28.50,  34,  21,   69,  116000.00),
    -- Minas Gerais (aumentado 2x)
    ('FIAT STRADA',          'MG', 'MG',  9.80,  42,  26,   96,   91000.00),
    ('CHEVROLET ONIX',       'MG', 'MG', 11.20,  51,  32,  110,   72500.00),
    ('HYUNDAI HB20',         'MG', 'MG', 12.50,  46,  26,   88,   74000.00),
    ('VOLKSWAGEN GOL',       'MG', 'MG', 15.10,  38,  18,   64,   54000.00),
    ('JEEP RENEGADE',        'MG', 'MG', 19.10,  28,  12,   42,  104000.00),
    ('HONDA CIVIC',          'MG', 'MG', 22.80,  24,  10,   32,  120000.00),
    ('TOYOTA COROLLA',       'MG', 'MG', 23.50,  29,  12,   38,  130000.00),
    -- Bahia (aumentado 2x)
    ('FIAT STRADA',          'BA', 'BA', 10.50,  35,  22,   80,   91000.00),
    ('CHEVROLET ONIX',       'BA', 'BA', 12.00,  41,  26,   92,   71500.00),
    ('HYUNDAI HB20',         'BA', 'BA', 13.20,  37,  22,   72,   73000.00),
    ('VOLKSWAGEN GOL',       'BA', 'BA', 15.10,  31,  14,   52,   54000.00),
    -- Ceará (aumentado 2x)
    ('FIAT STRADA',          'CE', 'CE', 10.80,  30,  18,   70,   91000.00),
    ('CHEVROLET ONIX',       'CE', 'CE', 12.30,  35,  22,   78,   71500.00),
    ('HYUNDAI HB20',         'CE', 'CE', 13.50,  32,  20,   68,   73000.00);

-- Helper: transmissões e versões variadas
CREATE TEMP TABLE seed_transmissions (tx TEXT);
INSERT INTO seed_transmissions VALUES ('Manual'), ('Automática'), ('CVT');

CREATE TEMP TABLE seed_versions (model TEXT, ver TEXT);
INSERT INTO seed_versions VALUES
    ('FIAT STRADA', '1.6 COMFORT PLUS FLEX'),
    ('FIAT STRADA', '1.3 FIRE FLEX'),
    ('CHEVROLET ONIX', '1.0 FLEX TURBO FLEX'),
    ('CHEVROLET ONIX', '1.0 LT FLEX'),
    ('HYUNDAI HB20', '1.6 COMFORT FLEX'),
    ('HYUNDAI HB20', '1.0 TGDI TURBO FLEX'),
    ('VOLKSWAGEN POLO', '1.6 MSI FLEX'),
    ('VOLKSWAGEN POLO', '1.0 MPI FLEX'),
    ('RENAULT KWID', '1.0 FLEX'),
    ('HONDA HR-V', '1.8 FLEX'),
    ('JEEP COMPASS', '1.8 FLEX'),
    ('HONDA CIVIC', '1.8 FLEX'),
    ('TOYOTA COROLLA', '1.8 FLEX'),
    ('FIAT TORO', '1.8 FLEX'),
    ('TOYOTA HILUX', '2.7 FLEX'),
    ('BMW 320I', '2.0 TURBO FLEX');

-- Anúncios ATIVOS: distribuição por loja e cidades
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year,
                      original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost)
SELECT gen_random_uuid(),
       'SEED-A-' || m.estado || '-' || m.model || '-' || i,
       'Seed',
       m.model,
       m.model,
       (SELECT ver FROM seed_versions WHERE model = m.model LIMIT 1 OFFSET (i - 1) % 2),
       (SELECT tx FROM seed_transmissions LIMIT 1 OFFSET (i % 3)),
       ROUND(m.preco * (0.88 + (i % 6) * 0.04), 2),
       m.estado,
       CASE m.estado
           WHEN 'SP' THEN (ARRAY['São Paulo', 'Campinas', 'Santos', 'Ribeirão Preto', 'Bauru', 'Sorocaba'])[1 + i % 6]
           WHEN 'RJ' THEN (ARRAY['Rio de Janeiro', 'Niterói', 'Duque de Caxias', 'Nova Iguaçu'])[1 + i % 4]
           WHEN 'MG' THEN (ARRAY['Belo Horizonte', 'Contagem', 'Betim', 'Juiz de Fora'])[1 + i % 4]
           WHEN 'BA' THEN (ARRAY['Salvador', 'Feira de Santana', 'Vitória da Conquista'])[1 + i % 3]
           WHEN 'CE' THEN (ARRAY['Fortaleza', 'Caucaia', 'Maracanaú'])[1 + i % 3]
           ELSE m.estado
       END,
       'Loja ' || m.estado || '-' || (i % 12),
       10000 + (i % 9) * 12000,
       2018 + (i % 6),
       NULL,
       NOW() - make_interval(days => 1 + (i % 45)),
       NOW(),
       'ACTIVE',
       NULL,
       FALSE
  FROM seed_models m, generate_series(1, m.ativos) AS i;

-- Anúncios VENDIDOS (últimos 30 dias)
-- Os `vendas_7d` primeiros: vendidos 0-7 dias atrás
-- O resto: vendidos 8-29 dias atrás
-- Tempo de pátio: dias ± 2 dias
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year,
                      original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost)
SELECT gen_random_uuid(),
       'SEED-S-' || m.estado || '-' || m.model || '-' || i,
       'Seed',
       m.model,
       m.model,
       (SELECT ver FROM seed_versions WHERE model = m.model LIMIT 1 OFFSET (i - 1) % 2),
       (SELECT tx FROM seed_transmissions LIMIT 1 OFFSET (i % 3)),
       ROUND(m.preco * (0.88 + (i % 6) * 0.04), 2),
       m.estado,
       CASE m.estado
           WHEN 'SP' THEN (ARRAY['São Paulo', 'Campinas', 'Santos', 'Ribeirão Preto', 'Bauru', 'Sorocaba'])[1 + i % 6]
           WHEN 'RJ' THEN (ARRAY['Rio de Janeiro', 'Niterói', 'Duque de Caxias', 'Nova Iguaçu'])[1 + i % 4]
           WHEN 'MG' THEN (ARRAY['Belo Horizonte', 'Contagem', 'Betim', 'Juiz de Fora'])[1 + i % 4]
           WHEN 'BA' THEN (ARRAY['Salvador', 'Feira de Santana', 'Vitória da Conquista'])[1 + i % 3]
           WHEN 'CE' THEN (ARRAY['Fortaleza', 'Caucaia', 'Maracanaú'])[1 + i % 3]
           ELSE m.estado
       END,
       'Loja ' || m.estado || '-' || (i % 12),
       10000 + (i % 9) * 12000,
       2018 + (i % 6),
       NULL,
       v.sold_at - make_interval(days => GREATEST(m.dias + ROUND(((i * 7 + (i % 3)) % 5) - 2), 0.5)::INT),
       v.sold_at,
       'SOLD',
       v.sold_at,
       FALSE
  FROM seed_models m, LATERAL generate_series(1, m.vendas_30d) AS i,
       LATERAL (SELECT NOW() -
                       CASE WHEN i <= m.vendas_7d
                            THEN make_interval(hours => 12 + ((i * 17) % 160))
                            ELSE make_interval(days => 8 + ((i - m.vendas_7d - 1) % 22))
                       END AS sold_at
       ) v;

-- Anúncios VENDIDOS (antigos: fora da janela de 30 dias)
-- Servem para validar que a janela móvel funciona corretamente
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year,
                      original_url, first_seen_at, last_seen_at, status, sold_at, is_ghost)
SELECT gen_random_uuid(),
       'SEED-OLD-' || m.estado || '-' || m.model || '-' || idx,
       'Seed',
       m.model,
       m.model,
       (SELECT ver FROM seed_versions WHERE model = m.model LIMIT 1 OFFSET (idx - 1) % 2),
       (SELECT tx FROM seed_transmissions LIMIT 1 OFFSET (idx % 3)),
       ROUND(m.preco * 0.92, 2),
       m.estado,
       NULL,
       'Loja ' || m.estado,
       45000 + (idx * 5000),
       2016 + (idx % 3),
       NULL,
       NOW() - make_interval(days => 70 + idx * 40),
       NOW() - make_interval(days => 65 + idx * 40),
       'SOLD',
       NOW() - make_interval(days => 65 + idx * 40),
       FALSE
  FROM seed_models m, generate_series(1, 2) AS idx;

-- 4. EXEMPLOS DETALHADOS para consulta de detalhes
-- HONDA CIVIC - Portfólio diverso em SP
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000001', 'WM-CIV-01', 'Webmotors', 'HONDA CIVIC', 'HONDA CIVIC', '1.8 FLEX', 'Automática',
     109000.00, 'SP', 'São Paulo', 'Particular - Zona Sul', 58000, 2020, 'https://www.webmotors.com.br/comprar/honda/civic/1',
     NOW() - INTERVAL '8 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000002', 'WM-CIV-02', 'Webmotors', 'HONDA CIVIC', 'HONDA CIVIC', '1.8 FLEX', 'Automática',
     115900.00, 'SP', 'São Paulo', 'Daitan Honda Ibirapuera', 42000, 2021, 'https://www.webmotors.com.br/comprar/honda/civic/2',
     NOW() - INTERVAL '15 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000003', 'WM-CIV-03', 'Webmotors', 'HONDA CIVIC', 'HONDA CIVIC', '1.8 FLEX', 'Automática',
     118500.00, 'SP', 'São Paulo', 'Honda Flora Morumbi', 48000, 2021, 'https://www.webmotors.com.br/comprar/honda/civic/3',
     NOW() - INTERVAL '18 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000004', 'WM-CIV-04', 'Webmotors', 'HONDA CIVIC', 'HONDA CIVIC', '1.8 FLEX', 'Automática',
     122000.00, 'SP', 'São Paulo', 'Auto Shopping Cristal', 35000, 2021, 'https://www.webmotors.com.br/comprar/honda/civic/4',
     NOW() - INTERVAL '12 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000005', 'WM-CIV-05', 'Webmotors', 'HONDA CIVIC', 'HONDA CIVIC', '1.8 FLEX', 'Automática',
     135000.00, 'SP', 'São Paulo', 'SMotors Veículos Premium', 22000, 2022, 'https://www.webmotors.com.br/comprar/honda/civic/5',
     NOW() - INTERVAL '5 days', NOW(), 'ACTIVE', NULL, FALSE);

-- TOYOTA COROLLA - Mix de revendedores em SP
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000010', 'WM-COR-01', 'Webmotors', 'TOYOTA COROLLA', 'TOYOTA COROLLA', '1.8 FLEX', 'Automática',
     121500.00, 'SP', 'São Paulo', 'Collection Motors', 50000, 2021, 'https://www.webmotors.com.br/comprar/toyota/corolla/1',
     NOW() - INTERVAL '9 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000011', 'WM-COR-02', 'Webmotors', 'TOYOTA COROLLA', 'TOYOTA COROLLA', '1.8 FLEX', 'Automática',
     128000.00, 'SP', 'São Paulo', 'Tsusho Toyota', 38000, 2022, 'https://www.webmotors.com.br/comprar/toyota/corolla/2',
     NOW() - INTERVAL '14 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000012', 'WM-COR-03', 'Webmotors', 'TOYOTA COROLLA', 'TOYOTA COROLLA', '1.8 FLEX', 'Automática',
     139900.00, 'SP', 'São Paulo', 'Grand Brasil Toyota', 19000, 2023, 'https://www.webmotors.com.br/comprar/toyota/corolla/3',
     NOW() - INTERVAL '6 days', NOW(), 'ACTIVE', NULL, FALSE);

-- CHEVROLET ONIX - Entrada em SP
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000020', 'WM-ONX-01', 'Webmotors', 'CHEVROLET ONIX', 'CHEVROLET ONIX', '1.0 LT FLEX', 'Manual',
     69500.00, 'SP', 'Campinas', 'Carrera Chevrolet', 47000, 2021, 'https://www.webmotors.com.br/comprar/chevrolet/onix/1',
     NOW() - INTERVAL '7 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000021', 'WM-ONX-02', 'Webmotors', 'CHEVROLET ONIX', 'CHEVROLET ONIX', '1.0 FLEX TURBO FLEX', 'Automática',
     74900.00, 'SP', 'Santo André', 'Vigorito Santo André', 33000, 2022, 'https://www.webmotors.com.br/comprar/chevrolet/onix/2',
     NOW() - INTERVAL '10 days', NOW(), 'ACTIVE', NULL, FALSE);

-- FIAT STRADA - Picape de entrada
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000030', 'WM-STR-01', 'Webmotors', 'FIAT STRADA', 'FIAT STRADA', '1.6 COMFORT PLUS FLEX', 'Manual',
     89900.00, 'SP', 'São Paulo', 'Sinal Fiat Mooca', 29000, 2022, 'https://www.webmotors.com.br/comprar/fiat/strada/1',
     NOW() - INTERVAL '6 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000031', 'WM-STR-02', 'Webmotors', 'FIAT STRADA', 'FIAT STRADA', '1.3 FIRE FLEX', 'Manual',
     96000.00, 'SP', 'São Paulo', 'Veneza Veículos', 18000, 2023, 'https://www.webmotors.com.br/comprar/fiat/strada/2',
     NOW() - INTERVAL '4 days', NOW(), 'ACTIVE', NULL, FALSE);

-- JEEP COMPASS - Premium entry-level
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000040', 'WM-COM-01', 'Webmotors', 'JEEP COMPASS', 'JEEP COMPASS', '1.8 FLEX', 'Automática',
     145000.00, 'SP', 'São Paulo', 'Dahruj Jeep', 32000, 2021, 'https://www.webmotors.com.br/comprar/jeep/compass/1',
     NOW() - INTERVAL '11 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000041', 'WM-COM-02', 'Webmotors', 'JEEP COMPASS', 'JEEP COMPASS', '1.8 FLEX', 'Automática',
     158000.00, 'SP', 'Campinas', 'Sinal Jeep Campinas', 21000, 2022, 'https://www.webmotors.com.br/comprar/jeep/compass/2',
     NOW() - INTERVAL '5 days', NOW(), 'ACTIVE', NULL, FALSE);

-- HYUNDAI HB20 - Popular em RJ
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000050', 'OLX-HB20-01', 'OLX', 'HYUNDAI HB20', 'HYUNDAI HB20', '1.0 COMFORT FLEX', 'Manual',
     68000.00, 'RJ', 'Rio de Janeiro', 'Particular', 56000, 2019, 'https://www.olx.com.br/hyundai/hb20/1',
     NOW() - INTERVAL '3 days', NOW(), 'ACTIVE', NULL, FALSE),
    ('b0000000-0000-0000-0000-000000000051', 'OLX-HB20-02', 'OLX', 'HYUNDAI HB20', 'HYUNDAI HB20', '1.6 COMFORT FLEX', 'Automática',
     74500.00, 'RJ', 'Niterói', 'Loja Star', 38000, 2021, 'https://www.olx.com.br/hyundai/hb20/2',
     NOW() - INTERVAL '12 days', NOW(), 'ACTIVE', NULL, FALSE);

-- VOLKSWAGEN GOL - Clássico em MG
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('b0000000-0000-0000-0000-000000000060', 'WM-GOL-01', 'Webmotors', 'VOLKSWAGEN GOL', 'VOLKSWAGEN GOL', '1.0 MPI FLEX', 'Manual',
     52000.00, 'MG', 'Belo Horizonte', 'VW Belo Horizonte', 64000, 2018, 'https://www.webmotors.com.br/comprar/vw/gol/1',
     NOW() - INTERVAL '2 days', NOW(), 'ACTIVE', NULL, FALSE);

-- Exemplos de vendidos recentemente (últimos 15 dias)
INSERT INTO listings (id, external_id, portal, normalized_model, raw_model, version, transmission,
                      price, location, city, store, mileage, vehicle_year, original_url,
                      first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    ('c0000000-0000-0000-0000-000000000001', 'SOLD-CIV-2024-01', 'Webmotors', 'HONDA CIVIC', 'HONDA CIVIC', '1.8 FLEX', 'Automática',
     118000.00, 'SP', 'São Paulo', 'Collection Motors', 55000, 2020, NULL,
     NOW() - INTERVAL '20 days', NOW() - INTERVAL '9 days', 'SOLD', NOW() - INTERVAL '9 days', FALSE),
    ('c0000000-0000-0000-0000-000000000002', 'SOLD-ONIX-2024-01', 'Webmotors', 'CHEVROLET ONIX', 'CHEVROLET ONIX', '1.0 LT FLEX', 'Manual',
     71000.00, 'SP', 'Campinas', 'Carrera Chevrolet', 42000, 2021, NULL,
     NOW() - INTERVAL '25 days', NOW() - INTERVAL '14 days', 'SOLD', NOW() - INTERVAL '14 days', FALSE),
    ('c0000000-0000-0000-0000-000000000003', 'SOLD-COROLLA-2024-01', 'Webmotors', 'TOYOTA COROLLA', 'TOYOTA COROLLA', '1.8 FLEX', 'Automática',
     130000.00, 'RJ', 'Rio de Janeiro', 'Tsusho Toyota', 48000, 2021, NULL,
     NOW() - INTERVAL '18 days', NOW() - INTERVAL '11 days', 'SOLD', NOW() - INTERVAL '11 days', FALSE);


-- 5. CALCULAR E INSERIR MÉTRICAS (o que o Worker faria)
-- Sem esperar o Worker, calcula as métricas direto para o seed
INSERT INTO model_market_metrics (normalized_model, location,
                                  active_listings_count,
                                  sold_last_7_days, sold_last_30_days,
                                  average_days_on_lot_7d, average_days_on_lot_30d,
                                  ranking_score_7d, ranking_score_30d,
                                  avg_price, updated_at)
SELECT
  l.normalized_model,
  l.location,
  COUNT(*) FILTER (WHERE l.status = 'ACTIVE') as active_listings_count,
  COUNT(*) FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '7 days') as sold_7d,
  COUNT(*) FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '30 days') as sold_30d,
  COALESCE(AVG(EXTRACT(EPOCH FROM (l.sold_at - l.first_seen_at)) / 86400.0)
    FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '7 days'), 0) as avg_days_7d,
  COALESCE(AVG(EXTRACT(EPOCH FROM (l.sold_at - l.first_seen_at)) / 86400.0)
    FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '30 days'), 0) as avg_days_30d,
  COALESCE(COUNT(*) FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '7 days')::NUMERIC /
    NULLIF(COALESCE(AVG(EXTRACT(EPOCH FROM (l.sold_at - l.first_seen_at)) / 86400.0)
      FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '7 days'), 0) + 5, 5), 0) as score_7d,
  COALESCE(COUNT(*) FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '30 days')::NUMERIC /
    NULLIF(COALESCE(AVG(EXTRACT(EPOCH FROM (l.sold_at - l.first_seen_at)) / 86400.0)
      FILTER (WHERE l.status = 'SOLD' AND l.sold_at > NOW() - INTERVAL '30 days'), 0) + 5, 5), 0) as score_30d,
  AVG(l.price) as avg_price,
  NOW() as updated_at
FROM listings l
WHERE l.is_ghost = FALSE
GROUP BY l.normalized_model, l.location;

-- ============================================================
-- RESUMO DO SEED
-- ============================================================
-- Usuários:
--   - admin@girorapido.com (ADMIN, senha: admin1234)
--   - user@girorapido.com (USER, senha: admin1234)
--
-- Dados de Teste:
--   - ~3500+ anúncios ACTIVE distribuídos em 5 estados (SP, RJ, MG, BA, CE)
--   - ~2500+ anúncios SOLD nos últimos 30 dias (para cálculo de métricas de giro)
--   - ~150+ anúncios SOLD antigos (60+ dias atrás, validação de janela móvel)
--   - Exemplos específicos para teste de detalhes (HONDA CIVIC, TOYOTA COROLLA, etc.)
--   - Informações de versão, transmissão e cidades para dashboard rico
--
-- Próximas etapas:
--   1. O Worker (GiroEngineJob) calculará model_market_metrics após 2 min de uptime
--   2. Dashboard pode filtrar por localidade, ordenar por ranking ou dias de pátio
--   3. Endpoints de detalhes funcionam com modelos específicos em SP/RJ
--
-- Para limpeza parcial (sem resetar sequences):
--   DELETE FROM listings WHERE portal = 'Seed';
--   DELETE FROM model_market_metrics WHERE updated_at < NOW() - INTERVAL '1 hour';
