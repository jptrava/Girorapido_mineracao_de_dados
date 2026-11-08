-- ============================================================
-- GiroRápido — Carga de Dados Mock (seed.sql)
-- ============================================================
-- Schema: docs/dados.md, Parte 1. Executar APÓS as migrations.
--
-- O seed simula o que o worker grava depois da ingestão (dados já limpos):
-- catálogo, anúncios e histórico de preço. model_market_metrics NÃO entra:
-- é calculado pelo worker (GiroEngineJob).
--
-- Estrutura:
-- 1. Limpeza das tabelas
-- 2. Usuários
-- 3. Catálogo (vehicle_models) coerente com os anúncios
-- 4. Anúncios gerados (ACTIVE, SOLD 30d, SOLD antigos)
-- 5. Casos-limite (ghost, não classificado, sem ano, sem cidade)
-- 6. Exemplos detalhados (consulta de detalhe)
-- 7. Histórico de preço
-- 8. Cálculo das métricas do ranking
-- 9. Oportunidades de particular (private_targets, private_listings)

-- 1. LIMPEZA
TRUNCATE TABLE listings, model_market_metrics, vehicle_models, users, private_listings, private_targets RESTART IDENTITY CASCADE;


-- 2. USUÁRIOS DE TESTE (Senha: admin1234)
INSERT INTO users (id, email, password_hash, role) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'admin@girorapido.com', '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'ADMIN'),
    ('a0000000-0000-0000-0000-000000000002', 'user@girorapido.com',  '$2a$10$7ke8QENVmFNiLIGn0FQ.weI3A3yUCW.oH3colxuuffyQIcR91nzza', 'USER');

-- Assinatura ativa fictícia do user@ (o admin acessa sem assinatura). Não existe no Stripe.
INSERT INTO subscriptions (id, user_id, stripe_customer_id, stripe_subscription_id, status, current_period_end) VALUES
    ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'cus_seed', 'sub_seed', 'active', now() + interval '30 days');


-- 3. MODELOS DE REFERÊNCIA
--    Por modelo/UF:
--    - `ativos`: anúncios ACTIVE
--    - `vendas_7d`: SOLD nos últimos 7 dias
--    - `vendas_30d`: SOLD nos últimos 30 dias (inclui os de 7d)
--    - `dias`: tempo médio de pátio
--    - `preco`: preço de referência (ano intermediário)
--    Ano-modelo varia de 2017 a 2023 e o preço acompanha (depreciação).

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
    -- São Paulo — alta concentração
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
    -- Rio de Janeiro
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
    -- Minas Gerais
    ('FIAT STRADA',          'MG', 'MG',  9.80,  42,  26,   96,   91000.00),
    ('CHEVROLET ONIX',       'MG', 'MG', 11.20,  51,  32,  110,   72500.00),
    ('HYUNDAI HB20',         'MG', 'MG', 12.50,  46,  26,   88,   74000.00),
    ('VOLKSWAGEN GOL',       'MG', 'MG', 15.10,  38,  18,   64,   54000.00),
    ('JEEP RENEGADE',        'MG', 'MG', 19.10,  28,  12,   42,  104000.00),
    ('HONDA CIVIC',          'MG', 'MG', 22.80,  24,  10,   32,  120000.00),
    ('TOYOTA COROLLA',       'MG', 'MG', 23.50,  29,  12,   38,  130000.00),
    -- Bahia
    ('FIAT STRADA',          'BA', 'BA', 10.50,  35,  22,   80,   91000.00),
    ('CHEVROLET ONIX',       'BA', 'BA', 12.00,  41,  26,   92,   71500.00),
    ('HYUNDAI HB20',         'BA', 'BA', 13.20,  37,  22,   72,   73000.00),
    ('VOLKSWAGEN GOL',       'BA', 'BA', 15.10,  31,  14,   52,   54000.00),
    -- Ceará
    ('FIAT STRADA',          'CE', 'CE', 10.80,  30,  18,   70,   91000.00),
    ('CHEVROLET ONIX',       'CE', 'CE', 12.30,  35,  22,   78,   71500.00),
    ('HYUNDAI HB20',         'CE', 'CE', 13.50,  32,  20,   68,   73000.00);

-- Catálogo coerente com os anúncios (marca = 1ª palavra do nome)
INSERT INTO vehicle_models (brand, model)
SELECT DISTINCT split_part(model, ' ', 1), substr(model, strpos(model, ' ') + 1)
  FROM seed_models;

-- Versões no formato da Webmotors (motor extraído do início da versão)
CREATE TEMP TABLE seed_versions (model TEXT, ver TEXT);
INSERT INTO seed_versions VALUES
    ('FIAT STRADA', '1.4 MPI WORKING CS 8V FLEX 2P MANUAL'),
    ('FIAT STRADA', '1.3 FIREFLY FLEX VOLCANO CD MANUAL'),
    ('CHEVROLET ONIX', '1.0 TURBO FLEX PREMIER AUTOMÁTICO'),
    ('CHEVROLET ONIX', '1.0 FLEX LT MANUAL'),
    ('HYUNDAI HB20', '1.6 16V FLEX COMFORT PLUS AUTOMÁTICO'),
    ('HYUNDAI HB20', '1.0 TGDI FLEX PLATINUM AUTOMÁTICO'),
    ('VOLKSWAGEN POLO', '1.0 200 TSI HIGHLINE AUTOMÁTICO'),
    ('VOLKSWAGEN POLO', '1.0 MPI TOTAL FLEX MANUAL'),
    ('VOLKSWAGEN GOL', '1.0 12V MPI TOTALFLEX TRENDLINE 4P MANUAL'),
    ('RENAULT KWID', '1.0 12V SCE FLEX ZEN MANUAL'),
    ('HONDA HR-V', '1.8 16V FLEX EX 4P AUTOMÁTICO'),
    ('JEEP COMPASS', '1.3 T270 TURBO FLEX LONGITUDE AT6'),
    ('JEEP COMPASS', '2.0 16V FLEX LONGITUDE AUTOMÁTICO'),
    ('HONDA CIVIC', '2.0 16V FLEXONE EXL 4P CVT'),
    ('TOYOTA COROLLA', '2.0 VVT-IE FLEX XEI DIRECT SHIFT'),
    ('FIAT TORO', '1.3 TURBO 270 FLEX FREEDOM AT6'),
    ('FIAT TORO', '2.4 16V MULTIAIR FLEX VOLCANO AT9'),
    ('TOYOTA HILUX', '2.8 D-4D TURBO DIESEL CD SRX 4X4 AUTOMÁTICO'),
    ('NISSAN KICKS', '1.6 16V FLEXSTART SENSE XTRONIC'),
    ('BMW 320I', '2.0 16V TURBO FLEX M SPORT AUTOMÁTICO'),
    ('BYD DOLPHIN', 'ELÉTRICO GS');


-- 4. ANÚNCIOS GERADOS
--    Ano = 2017 + (i % 7); preço deprecia ~5% por ano mais antigo; km cresce com a idade.
--    1 em cada 5 anúncios não tem published_at (detalhe do portal falhou):
--    nesses, o início do pátio é first_seen_at.
--    Dispersão realista (cada modelo + ano + UF tem perfil próprio):
--    - fator_giro: carro mais novo gira mais rápido (~6% por ano) × desvio fixo de ±20% por grupo;
--    - fator_preco: desvio fixo de ±10% no preço por grupo;
--    - ruído por anúncio no tempo de pátio: −3 a +7 dias (poucos carros encalham bem mais).
CREATE TEMP TABLE seed_rows AS
SELECT m.*, i, g.kind,
       split_part(m.model, ' ', 1)                       AS brand_name,
       substr(m.model, strpos(m.model, ' ') + 1)         AS model_name,
       2017 + (i % 7)                                    AS ano,
       (1 + (6 - i % 7) * 0.06)
         * (1 + ((abs(hashtext(m.model || m.estado || (i % 7))) % 41) - 20) / 100.0) AS fator_giro,
       1 + ((abs(hashtext(m.estado || (i % 7) || m.model)) % 21) - 10) / 100.0       AS fator_preco,
       (SELECT ver FROM seed_versions v WHERE v.model = m.model
         ORDER BY ver LIMIT 1 OFFSET (i % 2))            AS ver,
       CASE m.estado
           WHEN 'SP' THEN (ARRAY['São Paulo', 'Campinas', 'Santos', 'Ribeirão Preto', 'Bauru', 'Sorocaba'])[1 + i % 6]
           WHEN 'RJ' THEN (ARRAY['Rio de Janeiro', 'Niterói', 'Duque de Caxias', 'Nova Iguaçu'])[1 + i % 4]
           WHEN 'MG' THEN (ARRAY['Belo Horizonte', 'Contagem', 'Betim', 'Juiz de Fora'])[1 + i % 4]
           WHEN 'BA' THEN (ARRAY['Salvador', 'Feira de Santana', 'Vitória da Conquista'])[1 + i % 3]
           WHEN 'CE' THEN (ARRAY['Fortaleza', 'Caucaia', 'Maracanaú'])[1 + i % 3]
       END                                               AS cidade
  FROM seed_models m
 CROSS JOIN LATERAL (VALUES ('A', m.ativos), ('S', m.vendas_30d), ('OLD', 2)) AS g(kind, qty)
 CROSS JOIN LATERAL generate_series(1, g.qty) AS i;

INSERT INTO listings (id, portal, external_id, brand, model, normalized_model, raw_model, vehicle_year,
                      version, engine, transmission, state, city, price, mileage, store, original_url,
                      published_at, first_seen_at, last_seen_at, status, sold_at, is_ghost, attributes)
SELECT gen_random_uuid(),
       'Seed',
       'SEED-' || r.kind || '-' || r.estado || '-' || r.model || '-' || r.i,
       r.brand_name,
       r.model_name,
       r.model,
       r.model,
       r.ano,
       r.ver,
       replace(substring(r.ver FROM '^\s*(\d{1,2}[.,]\d)'), ',', '.'),
       CASE WHEN r.i % 3 = 0 THEN 'MANUAL' ELSE 'AUTOMATICO' END,
       r.estado,
       CASE WHEN r.kind = 'OLD' THEN NULL ELSE r.cidade END,
       ROUND(r.preco * (0.85 + (r.ano - 2020) * 0.05) * r.fator_preco * (0.94 + (r.i % 5) * 0.03), 2),
       (EXTRACT(YEAR FROM NOW())::INT - r.ano) * 12000 + (r.i % 5) * 3000,
       'Loja ' || r.estado || '-' || (r.i % 12),
       NULL,                                                        -- sem URL: o checker não visita anúncios fictícios
       CASE WHEN r.i % 5 = 0 THEN NULL ELSE t.lot_start END,
       t.lot_start + CASE WHEN r.i % 5 = 0 THEN INTERVAL '0' ELSE INTERVAL '12 hours' * (r.i % 2) END,
       COALESCE(t.sold_at, NOW()),
       CASE WHEN r.kind = 'A' THEN 'ACTIVE' ELSE 'SOLD' END,
       t.sold_at,
       FALSE,
       jsonb_build_object('fipePercent', 88 + (r.i % 20),
                          'color', (ARRAY['BRANCO', 'PRATA', 'PRETO', 'CINZA', 'VERMELHO'])[1 + r.i % 5])
  FROM seed_rows r
 CROSS JOIN LATERAL (
       SELECT s.sold_at,
              CASE WHEN r.kind = 'A'
                   -- idade do estoque acompanha o giro do grupo: de 1 dia até ~2,5× o giro
                   THEN NOW() - make_interval(days => 1 + (r.i * 13) % GREATEST(ROUND(r.dias * r.fator_giro * 2.5)::INT, 5))
                   ELSE s.sold_at - make_interval(secs => GREATEST(r.dias * r.fator_giro + (r.i * 37) % 11 - 3, 0.5) * 86400)
              END AS lot_start
         FROM (SELECT CASE r.kind
                          WHEN 'A'   THEN NULL::TIMESTAMPTZ
                          WHEN 'OLD' THEN NOW() - make_interval(days => 65 + r.i * 40)   -- fora da janela de 30 dias
                          ELSE NOW() - CASE WHEN r.i <= r.vendas_7d
                                            THEN make_interval(hours => 12 + ((r.i * 17) % 140))
                                            ELSE make_interval(days => 8 + ((r.i - r.vendas_7d - 1) % 22))
                                       END
                      END AS sold_at) s
 ) t;


-- 5. CASOS-LIMITE (devem ficar fora das métricas, exceto o sem cidade)
INSERT INTO listings (id, portal, external_id, brand, model, normalized_model, raw_model, vehicle_year,
                      version, engine, transmission, state, city, price, mileage, store,
                      published_at, first_seen_at, last_seen_at, status, sold_at, is_ghost) VALUES
    -- Ghost: ativo, não visto há 70 dias
    ('d0000000-0000-0000-0000-000000000001', 'Seed', 'EDGE-GHOST', 'VOLKSWAGEN', 'GOL', 'VOLKSWAGEN GOL', 'VOLKSWAGEN GOL', 2017,
     '1.0 12V MPI TOTALFLEX TRENDLINE 4P MANUAL', '1.0', 'MANUAL', 'SP', 'Campinas', 99000.00, 90000, 'Loja Esquecida',
     NOW() - INTERVAL '120 days', NOW() - INTERVAL '120 days', NOW() - INTERVAL '70 days', 'ACTIVE', NULL, TRUE),
    -- Não classificado (texto livre sem match no catálogo)
    ('d0000000-0000-0000-0000-000000000002', 'Seed', 'EDGE-NAO-CLASS', NULL, NULL, 'NAO_CLASSIFICADO', 'carro top completo', 2019,
     NULL, NULL, NULL, 'SP', 'São Paulo', 45000.00, 70000, 'Particular',
     NOW() - INTERVAL '5 days', NOW() - INTERVAL '5 days', NOW(), 'ACTIVE', NULL, FALSE),
    -- Sem ano-modelo
    ('d0000000-0000-0000-0000-000000000003', 'Seed', 'EDGE-SEM-ANO', 'FIAT', 'STRADA', 'FIAT STRADA', 'FIAT STRADA', NULL,
     '1.3 FIREFLY FLEX VOLCANO CD MANUAL', '1.3', 'MANUAL', 'SP', 'São Paulo', 88000.00, 30000, 'Loja SP-1',
     NOW() - INTERVAL '6 days', NOW() - INTERVAL '6 days', NOW(), 'ACTIVE', NULL, FALSE),
    -- Sem cidade: conta só na linha da UF (city = '')
    ('d0000000-0000-0000-0000-000000000004', 'Seed', 'EDGE-SEM-CIDADE', 'FIAT', 'STRADA', 'FIAT STRADA', 'FIAT STRADA', 2022,
     '1.3 FIREFLY FLEX VOLCANO CD MANUAL', '1.3', 'MANUAL', 'SP', NULL, 95000.00, 25000, 'Loja SP-2',
     NULL, NOW() - INTERVAL '9 days', NOW(), 'ACTIVE', NULL, FALSE);


-- 6. EXEMPLOS DETALHADOS (portal Webmotors, para a consulta de detalhe)
INSERT INTO listings (id, portal, external_id, brand, model, normalized_model, raw_model, vehicle_year,
                      version, engine, transmission, state, city, price, mileage, store, original_url,
                      published_at, first_seen_at, last_seen_at, status, sold_at, is_ghost, attributes) VALUES
    -- HONDA CIVIC 2021 em São Paulo
    ('b0000000-0000-0000-0000-000000000001', 'webmotors', 'WM-CIV-01', 'HONDA', 'CIVIC', 'HONDA CIVIC', 'HONDA CIVIC', 2021,
     '2.0 16V FLEXONE EXL 4P CVT', '2.0', 'AUTOMATICO', 'SP', 'São Paulo', 109000.00, 58000, 'Particular - Zona Sul',
     'https://www.webmotors.com.br/comprar/honda/civic/1', NOW() - INTERVAL '10 days', NOW() - INTERVAL '8 days', NOW(),
     'ACTIVE', NULL, FALSE, '{"fipePercent": 96, "color": "PRATA"}'),
    ('b0000000-0000-0000-0000-000000000002', 'webmotors', 'WM-CIV-02', 'HONDA', 'CIVIC', 'HONDA CIVIC', 'HONDA CIVIC', 2021,
     '2.0 16V FLEXONE EXL 4P CVT', '2.0', 'AUTOMATICO', 'SP', 'São Paulo', 115900.00, 42000, 'Daitan Honda Ibirapuera',
     'https://www.webmotors.com.br/comprar/honda/civic/2', NOW() - INTERVAL '15 days', NOW() - INTERVAL '15 days', NOW(),
     'ACTIVE', NULL, FALSE, '{"fipePercent": 101, "color": "PRETO"}'),
    ('b0000000-0000-0000-0000-000000000003', 'webmotors', 'WM-CIV-03', 'HONDA', 'CIVIC', 'HONDA CIVIC', 'HONDA CIVIC', 2021,
     '2.0 16V FLEXONE EXL 4P CVT', '2.0', 'AUTOMATICO', 'SP', 'São Paulo', 118500.00, 48000, 'Honda Flora Morumbi',
     'https://www.webmotors.com.br/comprar/honda/civic/3', NULL, NOW() - INTERVAL '18 days', NOW(),
     'ACTIVE', NULL, FALSE, '{"fipePercent": 104, "color": "BRANCO"}'),
    -- TOYOTA COROLLA 2022 em São Paulo
    ('b0000000-0000-0000-0000-000000000010', 'webmotors', 'WM-COR-01', 'TOYOTA', 'COROLLA', 'TOYOTA COROLLA', 'TOYOTA COROLLA', 2022,
     '2.0 VVT-IE FLEX XEI DIRECT SHIFT', '2.0', 'AUTOMATICO', 'SP', 'São Paulo', 121500.00, 50000, 'Collection Motors',
     'https://www.webmotors.com.br/comprar/toyota/corolla/1', NOW() - INTERVAL '9 days', NOW() - INTERVAL '9 days', NOW(),
     'ACTIVE', NULL, FALSE, '{"fipePercent": 94, "color": "CINZA"}'),
    ('b0000000-0000-0000-0000-000000000011', 'webmotors', 'WM-COR-02', 'TOYOTA', 'COROLLA', 'TOYOTA COROLLA', 'TOYOTA COROLLA', 2022,
     '2.0 VVT-IE FLEX XEI DIRECT SHIFT', '2.0', 'AUTOMATICO', 'SP', 'São Paulo', 128000.00, 38000, 'Tsusho Toyota',
     'https://www.webmotors.com.br/comprar/toyota/corolla/2', NOW() - INTERVAL '14 days', NOW() - INTERVAL '14 days', NOW(),
     'ACTIVE', NULL, FALSE, '{"fipePercent": 99, "color": "BRANCO"}'),
    -- CHEVROLET ONIX 2021 em Campinas
    ('b0000000-0000-0000-0000-000000000020', 'webmotors', 'WM-ONX-01', 'CHEVROLET', 'ONIX', 'CHEVROLET ONIX', 'CHEVROLET ONIX', 2021,
     '1.0 FLEX LT MANUAL', '1.0', 'MANUAL', 'SP', 'Campinas', 69500.00, 47000, 'Carrera Chevrolet',
     'https://www.webmotors.com.br/comprar/chevrolet/onix/1', NOW() - INTERVAL '7 days', NOW() - INTERVAL '7 days', NOW(),
     'ACTIVE', NULL, FALSE, '{"fipePercent": 97, "color": "VERMELHO"}'),
    -- Vendidos recentemente
    ('c0000000-0000-0000-0000-000000000001', 'webmotors', 'SOLD-CIV-01', 'HONDA', 'CIVIC', 'HONDA CIVIC', 'HONDA CIVIC', 2021,
     '2.0 16V FLEXONE EXL 4P CVT', '2.0', 'AUTOMATICO', 'SP', 'São Paulo', 118000.00, 55000, 'Collection Motors',
     NULL, NOW() - INTERVAL '20 days', NOW() - INTERVAL '20 days', NOW() - INTERVAL '9 days',
     'SOLD', NOW() - INTERVAL '9 days', FALSE, '{"fipePercent": 100, "color": "PRATA"}'),
    ('c0000000-0000-0000-0000-000000000002', 'webmotors', 'SOLD-ONX-01', 'CHEVROLET', 'ONIX', 'CHEVROLET ONIX', 'CHEVROLET ONIX', 2021,
     '1.0 FLEX LT MANUAL', '1.0', 'MANUAL', 'SP', 'Campinas', 71000.00, 42000, 'Carrera Chevrolet',
     NULL, NOW() - INTERVAL '25 days', NOW() - INTERVAL '25 days', NOW() - INTERVAL '14 days',
     'SOLD', NOW() - INTERVAL '14 days', FALSE, '{"fipePercent": 98, "color": "BRANCO"}');


-- 7. HISTÓRICO DE PREÇO
--    Todo anúncio tem o preço inicial. ~1/3 teve uma redução de 5% na metade do pátio.
CREATE TEMP TABLE seed_reduced AS
SELECT id, price, first_seen_at,
       first_seen_at + (COALESCE(sold_at, NOW()) - first_seen_at) / 2 AS reduced_at
  FROM listings
 WHERE abs(hashtext(external_id)) % 3 = 0
   AND COALESCE(sold_at, NOW()) > first_seen_at;

INSERT INTO listing_price_history (listing_id, price, observed_at)
SELECT l.id,
       CASE WHEN r.id IS NULL THEN l.price ELSE ROUND(l.price * 1.05, 2) END,
       l.first_seen_at
  FROM listings l
  LEFT JOIN seed_reduced r ON r.id = l.id;

INSERT INTO listing_price_history (listing_id, price, observed_at)
SELECT id, price, reduced_at FROM seed_reduced;


-- 8. CÁLCULO IMEDIATO DAS MÉTRICAS DO RANKING
-- Popula model_market_metrics com base nos anúncios gerados, permitindo ver os dados de imediato no dashboard
DELETE FROM model_market_metrics;

INSERT INTO model_market_metrics (
    normalized_model, vehicle_year, state, city, period_days, brand,
    active_count, new_count, sold_count,
    avg_days_on_lot, median_days_on_lot, median_stock_age_days,
    avg_price_active, median_price_active, avg_price_sold, median_price_sold,
    ranking_score, updated_at)
WITH base AS (
    SELECT l.normalized_model, l.vehicle_year, l.state, l.city, l.brand,
           l.status, l.price, l.sold_at, l.published_at,
           COALESCE(l.published_at, l.first_seen_at) AS lot_start
      FROM listings l
     WHERE l.is_ghost = false
       AND l.normalized_model <> 'NAO_CLASSIFICADO'
       AND l.vehicle_year IS NOT NULL
       AND COALESCE((l.attributes->>'auction')::boolean, false) = false  -- regra 1: exclui leilão/feirão (metadados)
       AND (l.status = 'ACTIVE' OR l.sold_at >= now() - INTERVAL '30 days')
),
facts AS (
    SELECT b.*, p.period_days,
           b.status = 'ACTIVE'                                         AS is_active,
           b.lot_start >= now() - make_interval(days => p.period_days) AS is_new,
           b.status = 'SOLD'
             AND b.sold_at >= now() - make_interval(days => p.period_days)
             AND b.published_at IS NOT NULL                            -- regra 2: venda só com data real de publicação
             AND b.sold_at > b.published_at + INTERVAL '4 days'        AS is_sold,  -- regra 3: anti-feirão (descarta permanência <= 4 dias)
           EXTRACT(EPOCH FROM b.sold_at - b.published_at) / 86400.0    AS days_on_lot,  -- giro 100% sobre published_at (NULL sem data)
           EXTRACT(EPOCH FROM now() - b.lot_start) / 86400.0           AS stock_age
      FROM base b
     CROSS JOIN (VALUES (7::smallint), (30::smallint)) AS p(period_days)
),
agg AS (
    SELECT normalized_model, state, period_days,
           CASE WHEN GROUPING(vehicle_year) = 1 THEN 0 ELSE vehicle_year END AS vehicle_year,
           CASE WHEN GROUPING(city) = 1 THEN '' ELSE city END               AS city,
           GROUPING(city)                                                    AS is_state_row,
           MAX(brand)                                                        AS brand,
           count(*) FILTER (WHERE is_active)                                 AS active_count,
           count(*) FILTER (WHERE is_new)                                    AS new_count,
           count(*) FILTER (WHERE is_sold)                                   AS sold_count,
           avg(days_on_lot) FILTER (WHERE is_sold)                           AS avg_days,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY days_on_lot) FILTER (WHERE is_sold)   AS median_days,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY stock_age)   FILTER (WHERE is_active) AS median_age,
           avg(price) FILTER (WHERE is_active)                               AS avg_price_active,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY price) FILTER (WHERE is_active)       AS median_price_active,
           avg(price) FILTER (WHERE is_sold)                                 AS avg_price_sold,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY price) FILTER (WHERE is_sold)         AS median_price_sold
      FROM facts
     GROUP BY GROUPING SETS (
           (normalized_model, vehicle_year, state, period_days, city),
           (normalized_model, vehicle_year, state, period_days),
           (normalized_model, state, period_days, city),
           (normalized_model, state, period_days)
     )
)
SELECT normalized_model, vehicle_year, state, city, period_days, brand,
       active_count, new_count, sold_count,
       round(avg_days::numeric, 2), round(median_days::numeric, 2), round(median_age::numeric, 2),
       round(avg_price_active, 2), round(median_price_active::numeric, 2),
       round(avg_price_sold, 2),   round(median_price_sold::numeric, 2),
       CASE WHEN sold_count > 0
            THEN round(sold_count / (avg_days::numeric + 5), 4)
            ELSE 0 END,
       now()
  FROM agg
 WHERE NOT (is_state_row = 0 AND city IS NULL)
   AND (active_count > 0 OR sold_count > 0);


-- 9. OPORTUNIDADES DE PARTICULAR (fictícias, só para desenvolvimento local)
--    Alvos = top 30 de cada UF. Cada alvo tem 3 anúncios com desconto variado (4% a 41%):
--    abaixo de 10% não entra na lista.
--    Casos-limite: poucas vendas no grupo, campos nulos, removido, sem verificação recente, modelo fora dos alvos.
INSERT INTO private_targets (state, normalized_model, vehicle_year, rank, selected_at)
SELECT state, normalized_model, vehicle_year, posicao, now()
  FROM (
    SELECT state, normalized_model, vehicle_year,
           row_number() OVER (PARTITION BY state ORDER BY ranking_score DESC, normalized_model, vehicle_year) AS posicao
      FROM model_market_metrics
     WHERE city = '' AND period_days = 30 AND vehicle_year > 0 AND median_price_sold IS NOT NULL
  ) ranqueados
 WHERE posicao <= 30;

INSERT INTO private_listings (
    id, external_id, brand, normalized_model, vehicle_year, version, engine, transmission,
    state, city, neighborhood, price, old_price, mileage, original_url,
    published_at, first_seen_at, last_seen_at, status, removed_at,
    reference_price, reference_count, reference_mileage, attributes)
WITH anuncios AS (
    SELECT t.state, t.normalized_model, t.vehicle_year, t.rank, n,
           m.brand, m.median_price_sold, m.sold_count,
           (4 + (t.rank * 7 + n * 11) % 38)::numeric AS desconto,
           c.cidades[1 + (t.rank + n) % 3] AS cidade,
           (ARRAY['Centro', 'Jardim Paulista', 'Vila Nova', 'Jardim das Flores', 'Parque Industrial'])
               [1 + (t.rank * n) % 5] AS bairro
      FROM private_targets t
      JOIN model_market_metrics m
        ON m.normalized_model = t.normalized_model AND m.vehicle_year = t.vehicle_year
       AND m.state = t.state AND m.city = '' AND m.period_days = 30
      JOIN (VALUES
            ('SP', ARRAY['São Paulo', 'Campinas', 'Itapevi']),
            ('RJ', ARRAY['Rio de Janeiro', 'Niterói', 'Duque de Caxias']),
            ('MG', ARRAY['Belo Horizonte', 'Contagem', 'Uberlândia']),
            ('BA', ARRAY['Salvador', 'Feira de Santana', 'Camaçari']),
            ('CE', ARRAY['Fortaleza', 'Caucaia', 'Sobral'])
           ) AS c(uf, cidades) ON c.uf = t.state
     CROSS JOIN generate_series(1, 5) AS n
     WHERE n <= 3 OR t.rank <= 2  -- 4º anúncio = removido; 5º = sem verificação recente
)
SELECT gen_random_uuid(),
       'seed-' || state || '-' || rank || '-' || n,
       brand, normalized_model, vehicle_year,
       initcap(substr(normalized_model, strpos(normalized_model, ' ') + 1)) || ' 1.0 Flex 12V 5P',
       '1.0',
       CASE WHEN n = 1 THEN 'Manual' WHEN n = 2 THEN 'Automático' END,  -- a OLX nem sempre informa o câmbio
       state, cidade, bairro,
       round(median_price_sold * (1 - desconto / 100), 2),
       CASE WHEN n = 2 THEN round(median_price_sold * (1 - desconto / 100) * 1.05, 2) END,
       CASE WHEN n = 3 AND rank % 5 = 0 THEN NULL ELSE 30000 + rank * 1700 + n * 4100 END,
       'https://www.olx.com.br/seed/' || lower(state) || '-' || rank || '-' || n,
       CASE WHEN rank % 7 <> 0 THEN now() - make_interval(days => n + rank % 6 + 1) END,
       now() - make_interval(days => n + rank % 6 + 10),
       CASE WHEN n = 5 THEN now() - INTERVAL '8 days' ELSE now() - make_interval(hours => rank % 20) END,
       CASE WHEN n = 4 THEN 'REMOVED' ELSE 'ACTIVE' END,
       CASE WHEN n = 4 THEN now() - INTERVAL '1 hour' END,
       median_price_sold,
       CASE WHEN rank % 9 = 0 THEN 3 ELSE GREATEST(sold_count, 5) END,
       CASE WHEN rank % 8 = 0 THEN NULL ELSE 28000 + rank * 1500 END,
       jsonb_build_object('color', 'Branco', 'hasAuction', rank % 11 = 0, 'isSettled', rank % 4 <> 0)
  FROM anuncios;

-- Modelo fora dos alvos: não pode aparecer na lista.
INSERT INTO private_listings (
    id, external_id, brand, normalized_model, vehicle_year, state, city, price, original_url,
    first_seen_at, last_seen_at, reference_price, reference_count)
VALUES (gen_random_uuid(), 'seed-fora-dos-alvos', 'FIAT', 'FIAT UNO', 2015, 'SP', 'São Paulo', 20000.00,
        'https://www.olx.com.br/seed/fora-dos-alvos', now() - INTERVAL '2 days', now(), 35000.00, 8);

