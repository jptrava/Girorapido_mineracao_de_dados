# Dados — Plano de Reestruturação

> **Status:** Partes 1, 2, 3 e 4 implementadas (08/10/2026); Parte 5 é banco de ideias.
> **Data:** 06/10/2026 (atualizado em 08/10/2026)
> **Regra:** nada é implementado antes de todas as partes estarem aprovadas.

| Parte | Tema | Status |
|---|---|---|
| [1](#parte-1--migrations-e-modelagem-do-banco) | Migrations e modelagem do banco | Implementada (1.9) |
| [2](#parte-2--arquitetura-do-worker) | Arquitetura do worker (multi-provedor), regras de ingestão e cálculo de métricas | Implementada (2.15) |
| [3](#parte-3--limpeza-do-payload-webmotors) | Limpeza do payload Webmotors | Implementada (3.7) |
| [4](#parte-4--alinhamento-e-otimização-do-backend) | Alinhamento e otimização do backend e frontend | Implementada (4.8) |
| [5](#parte-5--brainstorming-dados-em-decisões-do-lojista) | Brainstorming: dados em decisões do lojista | Ideias para o time avaliar |
| [6](#parte-6--oportunidades-de-compra-de-particular-olx) | Oportunidades de compra de particular (OLX + preço FIPE) | Implementada (6.8) |

---

## Objetivo de produto

Dashboard para o lojista de seminovos responder, **por modelo + ano** (ex.: *VW Gol 2017*):

- **Quanto tempo leva para vender** (giro / dias de pátio);
- **Por quanto o mercado anuncia e por quanto saíram os vendidos** (preço);
- **Quanto estoque está parado e há quanto tempo**.

Filtros obrigatórios: **estado**, **cidade**, **período (7 ou 30 dias)**, além dos já existentes (marca, busca, faixa de preço, faixa de dias, vendas mínimas).

O Postgres é a fonte de verdade. O worker é o único que escreve dados de mercado; o backend só lê.

---

# Parte 1 — Migrations e modelagem do banco

## 1.1 Diagnóstico do estado atual

| # | Problema | Impacto |
|---|---|---|
| D1 | O `V1__initial_schema.sql` foi **editado depois de aplicado** (commit `ecc9a32`) e perdeu o `INSERT` de `vehicle_models` | Banco novo nasce sem catálogo → todo anúncio vira `NAO_CLASSIFICADO`. Banco atual tem checksum divergente → backend falha no próximo boot (Flyway) |
| D2 | Catálogo **fechado** (86 modelos fixos) | Qualquer modelo fora da lista vira `NAO_CLASSIFICADO` e some do ranking — ou pior, aparece como um "modelo" chamado `NAO_CLASSIFICADO` |
| D3 | Métricas agregadas só por `(modelo, UF)` | Gol 2012 e Gol 2023 viram uma média só; preço e giro perdem significado |
| D4 | Filtros de cidade/ano no backend usam `EXISTS` em `listings`, mas os números mostrados continuam sendo da UF inteira e de todos os anos | Dashboard mostra número que não corresponde ao filtro |
| D5 | Giro calculado só com vendidos (viés de sobrevivência) | Modelo com estoque encalhado e 2 vendas rápidas aparece como "giro ótimo" |
| D6 | Só média, sem mediana; nenhum tratamento de outlier | Preço digitado errado ou carro esquecido distorce a métrica |
| D7 | `avg_price` mistura preço anunciado (ativos) com último preço dos vendidos | Duas perguntas de negócio diferentes numa só coluna |
| D8 | `first_seen_at` às vezes é a data de publicação do portal, às vezes o 1º scrape, sem distinção | Não dá para saber quais giros são confiáveis nem corrigir depois |
| D9 | Preço é sobrescrito a cada coleta | Perde-se "baixou X% e vendeu" |
| D10 | `location VARCHAR(255)` guarda UF | Nome genérico, tamanho sem sentido |
| D11 | Métricas duplicadas por coluna (`*_7d`, `*_30d`) | Backend escolhe com `CASE WHEN`; nova janela = migration |
| D12 | Campo novo de provedor exige migration + mudança em 2 entidades | Atrito para novas features |

---

## 1.2 Decisões tomadas

| # | Decisão | Alternativa descartada | Por quê |
|---|---|---|---|
| 1 | **Reescrever um V1 consolidado** e resetar o volume de dev | V2 incremental + `flyway repair` | Não há produção com dados reais. A partir do novo V1, migration aplicada nunca mais é editada |
| 2 | **Grão da métrica: modelo + ano-modelo** | Modelo + ano + motor | Motor fragmenta a amostra (muitas linhas com 1–2 vendas). `engine` já é gravado em `listings` para virar drill-down depois sem migration de dados |
| 3 | **Cidade pré-calculada** no read model, com linha extra `city = ''` = UF inteira | Agregar sob demanda no backend | Mantém a regra "backend nunca recalcula métricas". Mediana não é somável — a linha da UF precisa ser calculada à parte |
| 4 | **Período como linha** (`period_days ∈ {7, 30}`) | Colunas `_7d` / `_30d` | Query vira `WHERE period_days = :p`; nova janela (ex.: 90) não exige migration |
| 5 | **Extras do provedor em `attributes JSONB`** | Só colunas tipadas | Novo provedor/campo não exige migration. Campo vira coluna tipada quando entrar em filtro ou métrica |
| 6 | **Preço: média e mediana**, separados entre ativos e vendidos | Só média misturada | Mediana resiste a outlier; média mantida para comparação. Ativo = "quanto o mercado pede", vendido = "por quanto saiu" |
| 7 | **Dias de pátio: média e mediana** + **idade do estoque ativo** | Só média dos vendidos | Combate viés de sobrevivência (D5) |
| 8 | **Linha sem venda entra no dashboard** (score 0) | Esconder | Estoque parado é informação para o lojista |
| 9 | **Catálogo aberto** (`vehicle_models` cresce automaticamente) | Catálogo fixo em migration | Ver 1.3 |
| 10 | **Histórico de preço** só quando o preço muda | Snapshot a cada coleta | Volume mínimo, mesma informação |
| 11 | `published_at` separado de `first_seen_at` | Campo único | Início do pátio = `COALESCE(published_at, first_seen_at)`, mas sabemos a origem e dá para corrigir depois |
| 12 | Manter o nome `model_market_metrics` | Renomear | Menos churn de código; o conteúdo muda mesmo assim |
| 13 | **`active_count` = estoque atual + nova coluna `new_count`** (entradas no período) | Contar "oferta no período" (ativos + vendidos) | `active_count` continua honesto (concorrência hoje); `new_count` × `sold_count` mostra oferta vs demanda, que nenhuma coluna mostrava. A alternativa só reembalaria números existentes. Ver 1.8 |
| 32 | **Nível modelo no read model**: linhas com `vehicle_year = 0` = todos os anos do modelo (mesma ideia de `city = ''`) | Só modelo + ano | Pedido da reunião do time (hierarquia modelo → ano → motor): o dashboard pode mostrar o modelo consolidado e expandir para os anos. Medianas não somam entre anos, então o nível modelo é calculado à parte, no mesmo SQL. Sem mudança de schema |

---

## 1.3 Catálogo aberto de modelos

**Problema:** com catálogo fixo, modelo fora da lista é perdido (D2).

**Solução:** o catálogo deixa de ser uma lista pré-definida e passa a ser **alimentado pela ingestão**.

| Tipo de provedor | Como chega marca/modelo | O que o worker faz |
|---|---|---|
| **Estruturado** (Webmotors: `Make.Value`, `Model.Value`) | Campos separados e padronizados pelo portal | Canoniza (maiúsculas, trim, espaços simples) e faz `INSERT ... ON CONFLICT DO NOTHING` em `vehicle_models`. Usa direto como `brand` / `model` |
| **Texto livre** (ex.: OLX futuro) | Título livre ("gol g6 1.0 flex completo") | Usa o `VehicleNormalizer` (fuzzy) **contra o catálogo já populado pelos provedores estruturados**. Sem match → `NAO_CLASSIFICADO` |

Consequências:

- Nenhum modelo da Webmotors é barrado; o catálogo cresce sozinho.
- A migration **não precisa** de `INSERT` de catálogo. O seed de dev popula o catálogo coerente com os anúncios do seed.
- `NAO_CLASSIFICADO` continua existindo só para texto livre sem match e **fica fora das métricas** (fica em `listings` para auditoria/reprocessamento).
- Divergência de grafia entre portais (ex.: "MERCEDES-BENZ" vs "Mercedes Benz") é tratada quando o 2º provedor existir — provavelmente com uma tabela de aliases. **Não entra agora.**
- `vehicle_models` ganha `created_at` para auditar o que entrou automaticamente.
- Algoritmo de resolução: seção 2.7.

---

## 1.4 Schema proposto (novo V1)

```sql
-- Catálogo aberto: alimentado pela ingestão de provedores estruturados
CREATE TABLE vehicle_models (
    id          SERIAL PRIMARY KEY,
    brand       VARCHAR(100) NOT NULL,
    model       VARCHAR(255) NOT NULL,
    normalized  VARCHAR(255) NOT NULL GENERATED ALWAYS AS (brand || ' ' || model) STORED,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CONSTRAINT uq_vehicle_models_brand_model UNIQUE (brand, model)
);

-- Fato: 1 linha por anúncio por portal
CREATE TABLE listings (
    id                UUID PRIMARY KEY,
    portal            VARCHAR(50)  NOT NULL,
    external_id       VARCHAR(100) NOT NULL,

    brand             VARCHAR(100),               -- canônico; null se não classificado
    model             VARCHAR(255),               -- canônico; null se não classificado
    normalized_model  VARCHAR(255) NOT NULL,      -- brand || ' ' || model, ou 'NAO_CLASSIFICADO'
    raw_model         VARCHAR(255),               -- texto original do portal
    vehicle_year      INTEGER,                    -- ano-modelo; null = fora das métricas
    version           VARCHAR(255),
    engine            VARCHAR(20),                -- ex.: '1.0', '1.6'; drill-down futuro
    transmission      VARCHAR(30),

    state             VARCHAR(2)   NOT NULL,      -- UF (antes: location); CHECK (length(state) = 2)
    city              VARCHAR(100),

    price             NUMERIC(12,2) NOT NULL,     -- preço atual
    mileage           INTEGER,
    store             VARCHAR(255),
    original_url      TEXT,

    published_at      TIMESTAMPTZ,                -- data de publicação no portal (pode faltar)
    first_seen_at     TIMESTAMPTZ  NOT NULL,      -- 1ª vez que coletamos
    last_seen_at      TIMESTAMPTZ  NOT NULL,      -- última vez visto ativo
    status            VARCHAR(20)  NOT NULL DEFAULT 'ACTIVE',
    sold_at           TIMESTAMPTZ,
    is_ghost          BOOLEAN      NOT NULL DEFAULT FALSE,

    attributes        JSONB        NOT NULL DEFAULT '{}',  -- extras do provedor (fipePercent, color, bodyType...)

    CONSTRAINT uq_listings_portal_external_id UNIQUE (portal, external_id),
    CONSTRAINT chk_listings_status   CHECK (status IN ('ACTIVE', 'SOLD')),
    CONSTRAINT chk_listings_sold_at  CHECK ((status = 'ACTIVE' AND sold_at IS NULL)
                                         OR (status = 'SOLD'   AND sold_at IS NOT NULL)),
    CONSTRAINT chk_listings_price    CHECK (price >= 0),
    CONSTRAINT chk_listings_mileage  CHECK (mileage IS NULL OR mileage >= 0),
    CONSTRAINT chk_listings_year     CHECK (vehicle_year IS NULL OR vehicle_year >= 1900),
    CONSTRAINT chk_listings_dates    CHECK (last_seen_at >= first_seen_at)
);

CREATE INDEX idx_listings_status_state       ON listings (status, state);
CREATE INDEX idx_listings_model_year_place   ON listings (normalized_model, vehicle_year, state, city);
CREATE INDEX idx_listings_last_seen_at       ON listings (last_seen_at);
CREATE INDEX idx_listings_sold_at            ON listings (sold_at) WHERE status = 'SOLD';

-- Histórico: 1 linha na criação + 1 linha a cada mudança de preço
CREATE TABLE listing_price_history (
    listing_id   UUID          NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
    price        NUMERIC(12,2) NOT NULL,
    observed_at  TIMESTAMPTZ   NOT NULL,
    CONSTRAINT pk_listing_price_history PRIMARY KEY (listing_id, observed_at)
);

-- Read model do dashboard: escrito só pelo worker
CREATE TABLE model_market_metrics (
    normalized_model        VARCHAR(255) NOT NULL,
    vehicle_year            INTEGER      NOT NULL,                  -- 0 = todos os anos (decisão 32)
    state                   VARCHAR(2)   NOT NULL,
    city                    VARCHAR(100) NOT NULL DEFAULT '',   -- '' = UF inteira
    period_days             SMALLINT     NOT NULL,

    brand                   VARCHAR(100) NOT NULL,              -- filtro de marca sem LIKE

    active_count            INTEGER      NOT NULL DEFAULT 0,       -- estoque agora (igual em 7 e 30)
    new_count               INTEGER      NOT NULL DEFAULT 0,       -- entradas no período
    sold_count              INTEGER      NOT NULL DEFAULT 0,

    avg_days_on_lot         NUMERIC(10,2),                      -- null = sem venda no período
    median_days_on_lot      NUMERIC(10,2),
    median_stock_age_days   NUMERIC(10,2),                      -- null = sem estoque ativo

    avg_price_active        NUMERIC(12,2),
    median_price_active     NUMERIC(12,2),
    avg_price_sold          NUMERIC(12,2),
    median_price_sold       NUMERIC(12,2),

    ranking_score           NUMERIC(12,4) NOT NULL DEFAULT 0,
    updated_at              TIMESTAMPTZ  NOT NULL,

    CONSTRAINT pk_model_market_metrics
        PRIMARY KEY (normalized_model, vehicle_year, state, city, period_days),
    CONSTRAINT chk_mmm_period CHECK (period_days IN (7, 30)),
    CONSTRAINT chk_mmm_counts CHECK (active_count >= 0 AND new_count >= 0 AND sold_count >= 0)
);

-- Consulta principal do dashboard: UF + cidade + período, ordenado por score
CREATE INDEX idx_mmm_place_period_score
    ON model_market_metrics (state, city, period_days, ranking_score DESC);

-- users: inalterada em relação ao V1 atual
```

---

## 1.5 Definição das métricas

Calculadas pelo worker para cada chave `(normalized_model, vehicle_year, state, city, period_days)`. Implementação em SQL: seção 2.10.

**Universo considerado:** `is_ghost = false`, `normalized_model <> 'NAO_CLASSIFICADO'`, `vehicle_year IS NOT NULL`, `COALESCE((attributes->>'auction')::boolean, false) = false` (exclusão de leilões e feirões de desova via metadados).

**Início do pátio:** `lot_start = COALESCE(published_at, first_seen_at)`. Usado só para estoque (`is_new`, `stock_age`). Venda e giro usam exclusivamente `published_at`: anúncio sem data real não conta como venda.

| Coluna | Definição |
|---|---|
| `active_count` | Anúncios `ACTIVE` no momento do cálculo. Mesmo valor para 7 e 30 (é um retrato do agora) |
| `new_count` | Anúncios (qualquer status) com `lot_start` dentro dos últimos `period_days`. Comparado com `sold_count`, indica oferta vs demanda: `new_count > sold_count` = estoque do mercado crescendo |
| `sold_count` | Anúncios `SOLD` com `sold_at` dentro dos últimos `period_days`, `published_at` preenchido e permanência estritamente maior que 4 dias (`sold_at > published_at + INTERVAL '4 days'`) e saída detectada até 108 h depois da última vez visto no ar (`sold_at <= last_seen_at + INTERVAL '108 hours'`) — mesma amostra de `avg_days_on_lot`; descarta feirões de fim de semana, cancelamentos, baixas espúrias e vendas com data de saída imprecisa |
| `avg_days_on_lot` / `median_days_on_lot` | Sobre os vendidos no período: `sold_at − published_at` em dias fracionários. Sem `published_at`, permanência ≤ 4 dias ou negativa, ou janela de detecção > 108 h: descartado |
| `median_stock_age_days` | Sobre os ativos: `now − lot_start` em dias |
| `avg_price_active` / `median_price_active` | Preço atual dos ativos |
| `avg_price_sold` / `median_price_sold` | Último preço dos vendidos no período |
| `ranking_score` | `sold_count / (avg_days_on_lot + 5)`; 0 sem vendas (fórmula atual mantida) |

**Janela de detecção da saída (regra 4):** `sold_at` é o momento em que o checker *percebeu* a saída, não o momento em que ela aconteceu. A saída real está entre `last_seen_at` (última vez visto no ar, pelo scraper ou pelo checker) e `sold_at`. Quando o checker falha (403/429/5xx/timeout) em rodadas seguidas, essa janela cresce e o giro fica inflado. Por isso a venda só entra nas métricas de venda se `sold_at − last_seen_at ≤ 108 h`. O anúncio continua `SOLD` no banco; só fica fora de `sold_count`, tempo de pátio e preço de venda.

Por que 108 h, com o checker a cada 2 dias (execução de ~3 h para 85 mil anúncios) e o scraper semanal:

| Cenário | Janela máxima | Conta? |
|---|---|---|
| Sem falha (inclui o pulo de 24 h depois do scraper) | ~75 h | Sim |
| 1 falha, último visto pelo checker | ~99 h | Sim |
| 1 falha, último visto pelo scraper e pulado na rodada seguinte | ~123 h | Não |
| 2 falhas ou mais | ≥ ~120 h | Não |

Vale enquanto a execução do checker ficar abaixo de ~30 h. Se o intervalo do checker mudar, a constante no `GiroEngineJob` muda junto. Para reduzir as falhas na origem, o checker faz uma repescagem única dos erros no fim de cada execução (2.12).

**Regras de linha:**

- Linha existe se `active_count > 0` **ou** `sold_count > 0` (decisão 8). `new_count` sozinho não cria linha: toda entrada no período ou está ativa ou foi vendida no período — exceto ghosts, que ficam fora do universo.
- Para cada modelo também é gerada a linha `vehicle_year = 0` (todos os anos), por cidade e para a UF (decisão 32).
- Para cada cidade é gerada uma linha com `city = <cidade>`; para a UF, uma linha com `city = ''` que inclui **todos** os anúncios da UF, inclusive os sem cidade.
- "Amostra baixa" (`sold_count < 3`) **não** vira coluna: o frontend deriva de `sold_count`.
- Rodada substitui o read model inteiro; linhas não recalculadas são removidas (comportamento atual mantido).

**🔶 A definir na implementação:**

| Ponto | Recomendação inicial | Alternativa |
|---|---|---|
| **Outliers** (mediana já é robusta; médias não) | Limites globais de sanidade no universo: preço entre R$ 3.000 e R$ 2.000.000; `days_on_lot ≤ 365`. Ajustar após o perfilamento dos dados (Parte 3) | Média aparada (descartar abaixo do P5 e acima do P95 do grupo) — exige CTE extra; só se os limites globais não bastarem |
| **`new_count` com dado inconsistente** (venda com `sold_at < lot_start`) | Conta como entrada (usa só `lot_start`) | Exigir dado consistente também em `is_new` |

---

## 1.6 O que fica de fora (por enquanto)

| Item | Quando entra |
|---|---|
| `engine` na chave das métricas (drill-down por motor) | Quando o produto pedir; só muda a chave do agrupamento |
| Tabela de aliases de marca/modelo entre portais | Quando existir o 2º provedor |
| Tabela de provedores/fontes | Quando `portal` como texto não bastar |
| Percentis além da mediana (P25/P75) | Se o dashboard quiser mostrar faixa de preço |
| Métricas derivadas do histórico de preço (% de redução até a venda etc.) | Ver 2.9 — tabela já existe, read model ainda não |

---

## 1.7 Plano de implementação

> Executado só depois de todas as partes aprovadas, porque as mudanças de entidade, ingestão e backend andam juntas.

1. **Migration**
   - Substituir `apps/backend/src/main/resources/db/migration/V1__initial_schema.sql` pelo schema da seção 1.4.
   - Atualizar `apps/backend/scripts/clean-db.sql` para as tabelas novas.
2. **Entidades JPA (duplicadas, `ddl-auto=validate`)**
   - Worker: `DealerListing` (novas colunas, `location` → `state`), `ModelMarketMetric` + `ModelMarketMetricId` (nova chave e colunas), `VehicleModel` (`created_at`; continua `@Immutable`, porque a escrita é `INSERT … ON CONFLICT` nativo — 2.7), nova `ListingPriceHistory`.
   - Backend: `Listing`, `ModelMarketMetric`, `ModelMarketMetricId` — detalhado na Parte 4.
3. **Backend**: adaptação de repositórios, DTOs e endpoints ao novo schema — **Parte 4**.
4. **Seed de dev** (`apps/backend/scripts/seed.sql`)
   - Gerar catálogo + anúncios no formato real da Webmotors (marca/modelo em maiúsculas, ano-modelo, versão, cidade), com `published_at` preenchido na maioria e vazio em alguns, e histórico de preço para parte deles.
   - Métricas **não** entram no seed: são calculadas pelo worker.
5. **Reset do ambiente de dev**
   ```bash
   docker compose -f infrastructure/docker-compose.yml down -v
   docker compose -f infrastructure/docker-compose.yml up -d --build
   ./apps/backend/scripts/seed.sh
   ```
6. **Verificação**
   - Backend e worker sobem sem erro de `validate` do Hibernate.
   - `mvn test` (backend) e `./scripts/test.sh` (worker) passam.
   - Após o 1º ciclo do `GiroEngineJob`: `model_market_metrics` tem linhas `city = ''` e por cidade, para 7 e 30; nenhuma linha `NAO_CLASSIFICADO`.
   - `new_count` de 30 dias ≥ `new_count` de 7 dias na mesma chave; `active_count` igual nas duas.
   - Dashboard em http://localhost:5173: filtros de estado, cidade e período mudam os números.
7. **Documentação**: atualizar `.claude/CLAUDE.md` (seção Banco de dados). O antigo `docs/ANALISE_RANKING_VARIANTES.md` (proposta da reunião do time) foi removido: este documento o substitui.

---

## 1.8 Pontos em aberto

### `active_count`: o que conta como "estoque"?

**Hoje no código:** retrato do estoque no momento do cálculo, independente do período.

- `DealerListingRepository.findForMetrics` carrega **todos** os `ACTIVE` não-ghost, sem filtro de data (só os `SOLD` são filtrados por `sold_at >= now − 30d`).
- `GiroEngineJob.aggregate` faz `incrementActive()` para cada `ACTIVE` do grupo `(modelo, UF)`; existe uma única coluna `active_listings_count`, sem versão 7d/30d.
- O frontend exibe esse número no card de detalhe (`MetricCards.tsx`), igual para 7 e 30 dias.

| Opção | Definição | Varia com o período? | Responde |
|---|---|---|---|
| A. Estoque atual (como hoje) | `ACTIVE` agora | Não | "Quanta concorrência existe hoje?" |
| B. Oferta no período | `ACTIVE` agora + `SOLD` no período | Sim | "Quantos passaram pelo mercado?" — redundante com A + `sold_count` |
| **C. A + entradas no período** (recomendada) | `active_count` como hoje + nova coluna `new_count` = anúncios com `lot_start` dentro do período | `new_count` sim | Concorrência hoje + oferta vs demanda (`new_count` × `sold_count`) |

**Decisão:** opção **C** (decisão 13). `active_count` mantém a semântica atual e entra a coluna `new_count` em `model_market_metrics`.

_Sem pontos em aberto na Parte 1 no momento._

## 1.9 Status da implementação

**Implementado** (passos 1, 2, 4 e 7 do plano 1.7):

- `V1__initial_schema.sql` reescrito com o schema de 1.4; `clean-db.sql` e `seed.sql` atualizados.
- Entidades: worker (`DealerListing`, `ModelMarketMetric`, `ModelMarketMetricId`, `VehicleModel`, nova `ListingPriceHistory`) e backend (`Listing`, `ModelMarketMetric`, `ModelMarketMetricId`).
- Documentação: `.claude/CLAUDE.md` (o antigo `docs/ANALISE_RANKING_VARIANTES.md` foi removido depois, substituído por este documento).

**Desvios do texto original:**

| Item | Planejado | Implementado | Motivo |
|---|---|---|---|
| Tipo de `state` | `CHAR(2)` | `VARCHAR(2)` + `CHECK (length(state) = 2)` | O Postgres reporta `CHAR` como `bpchar`, que o `ddl-auto=validate` do Hibernate não aceita como `String`; mesmo efeito prático |
| `VehicleModel` | Deixa de ser `@Immutable` | Continua `@Immutable` | A escrita do catálogo aberto é `INSERT … ON CONFLICT` nativo (2.7) |

**Validado:** migration + seed + SQL de métricas (2.10) executados juntos em Postgres 16 descartável — ~3.150 ativos, ~7.600 vendidos, 40 modelos no catálogo, ~14 mil linhas de histórico de preço, ~2.900 linhas de métricas por período, nenhuma linha `NAO_CLASSIFICADO`.

**Quebrado até as próximas partes** (decisão: implementar a Parte 1 isolada):

| Serviço | Onde | Resolvido em |
|---|---|---|
| Backend | ~~`RankingService` não compila; queries JPQL usam colunas antigas~~ | **Resolvido na Parte 4** (4.8) |
| Worker | ~~`GiroEngineJob` não compila; ingestão lê o payload antigo~~ | **Resolvido na Parte 2** (2.15) |
| Dashboard | ~~Sem dados até o backend ler o novo read model~~ | **Resolvido na Parte 4** (4.8) |

**Verificado:** passos 5 e 6 do plano 1.7 executados junto com a Parte 4 (seção 4.8).

---

# Parte 2 — Arquitetura do worker

## 2.1 Diagnóstico do estado atual

| # | Problema | Impacto |
|---|---|---|
| W1 | Contrato do stream = 15 campos soltos, sem identificação de versão | Qualquer mudança de formato quebra o worker sem aviso |
| W2 | Tradução Webmotors → modelo comum feita no scraper (Node); worker recebe só o que o scraper decidiu mandar | Campos coletados (`fipePercent`, cor, carroceria, `goodDeal`…) são descartados antes do worker; campo novo exige mudar scraper + contrato |
| W3 | Mensagem com erro transitório fica no PEL para sempre (`ReadOffset.lastConsumed()` = `>` nunca reentrega; não há `XAUTOCLAIM`) | Perda silenciosa de dados |
| W4 | Mensagem inválida recebe ack e é descartada só com log | Sem como auditar ou reprocessar |
| W5 | Stream nunca é aparado (`XACK` não remove) | Memória do Redis cresce ~20 mil entradas por coleta, indefinidamente |
| W6 | Checker escreve `listings` direto no Postgres (Node) e o worker também (Java) | Duas fontes de escrita com regras separadas; SOLD não pode ser revertido de forma consistente |
| W7 | `GiroEngineJob` carrega todos os anúncios na memória e agrega em Java | Mediana, cidade + UF e período-como-linha (Parte 1) exigiriam muito código Java novo |
| W8 | Código morto/duplicado: `TimeToSellCalculator`/`TimeToSellResult` (só testes usam), `markListingsAsSold` desligado por flag, `backend-output.ts` legado no scraper | Ruído e falsa impressão de funcionalidade |
| W9 | Pacotes por tipo técnico (`job/`, `processing/`, `consumer/`) | Diverge da convenção por feature do backend |
| W10 | `first_seen_at` nunca é corrigido; anúncio SOLD que reaparece continua SOLD | Giro errado para sempre; falso positivo do checker vira venda permanente |

## 2.2 Decisões tomadas

| # | Decisão | Alternativa descartada | Por quê |
|---|---|---|---|
| 14 | **Adapter por provedor no worker**, escolhido pelo identificador do envelope (Strategy) | Scraper publica formato canônico | O núcleo não conhece provedores; regra de negócio fica toda em Java; scrapers ficam "burros" (coletam e publicam) |
| 15 | **Adapter só traduz** (`payload → CanonicalListing`); persistência, catálogo e regras de status ficam num **pipeline fixo** comum | Cada Strategy processa e persiste sozinha | Regras de negócio (upsert, histórico de preço, reativação de SOLD) seriam copiadas por provedor e divergiriam |
| 16 | **Resolução via Spring**: `List<ProviderAdapter>` injetada → `Map<provider, adapter>` no construtor do serviço | Classe `Resolver`/`Factory` dedicada | O Spring já é a factory; classe extra seria camada sem função (CLAUDE.md: arquitetura achatada) |
| 17 | **Escolha por chave** (`envelope.provider`) | Chain of Responsibility (`supports(payload)`) | O envelope já diz a origem; lookup O(1), sem ambiguidade |
| 18 | **Envelope versionado** com payload JSON | Campos soltos | Mudança de formato vira `schemaVersion` novo sem quebrar mensagens antigas |
| 19 | **Payload Webmotors = `ScrapedVehicle` completo** (~1 KB) | Item bruto da API sem mídia | Traz todos os campos hoje descartados (vão para `attributes`), tamanho pequeno, não acopla o worker ao formato interno da Webmotors |
| 20 | **Checker publica eventos no stream**; worker é o **único escritor** de `listings` | Checker continua com `UPDATE` direto | Regra de SOLD/reativação num lugar só; coerente com a Parte 1 ("o worker é o único que escreve dados de mercado") |
| 21 | **Métricas em um único SQL no Postgres** (`INSERT … SELECT` com `GROUPING SETS` + `percentile_cont`) | Agregação em Java na memória | Mediana, cidade + UF e período saem nativos do SQL; não carrega a base na memória; substitui `MetricAccumulator` |
| 22 | **Retry com `XAUTOCLAIM` + DLQ** | Manter PEL sem releitura | Erro transitório é reprocessado; erro permanente fica auditável |
| 23 | **`XDEL` após `XACK`** | `MAXLEN` no `XADD` | Stream guarda só o que falta processar; `MAXLEN` pode apagar mensagem ainda não lida se o worker atrasar |
| 24 | **Pacotes por feature** | Manter por tipo técnico | Mesma convenção do backend |

## 2.3 Visão geral

```
 apps/scraper (coleta)  ─┐                         ┌──────────── apps/worker ──────────────────────────────┐
   type=listing.observed │                         │                                                       │
                         ├─► girorapido:events ───►│ RedisStreamConsumer                                   │
 apps/scraper (checker) ─┘     (Redis Stream)      │   ack + XDEL │ XAUTOCLAIM │ DLQ                       │
   type=listing.removed                            │        ▼                                              │
   type=listing.alive                              │ ListingIngestionService  (pipeline fixo)              │
                                                   │   1. adapters.get(provider) ──► WebmotorsAdapter      │
                                                   │   2. adapter.toCanonical()  ◄── (OlxAdapter…)         │
                                                   │   3. catálogo aberto (VehicleCatalogService)          │
                                                   │   4. upsert listing + price history                   │
                                                   │   5. regras de status (SOLD / reativação / heartbeat) │
                                                   │                                                       │
                                                   │ GiroEngineJob  ── 1 SQL ──► model_market_metrics      │
                                                   │ GhostDetectionJob                                     │
                                                   └───────────────────────┬───────────────────────────────┘
                                                                           ▼
                                                                      PostgreSQL
```

## 2.4 Contrato do stream (envelope v1)

Cada mensagem do `girorapido:events` tem os campos (todos strings, como exige o Redis Stream):

| Campo | Obrigatório | Exemplo | Uso |
|---|---|---|---|
| `schemaVersion` | sim | `1` | Versão do envelope/payload |
| `provider` | sim | `webmotors` | Chave do adapter (minúsculo, estável) |
| `type` | sim | `listing.observed` | Tipo do evento (abaixo) |
| `externalId` | sim | `56123987` | ID do anúncio no provedor |
| `observedAt` | sim | `2026-10-06T13:00:00Z` | Momento da observação (ISO-8601 UTC) |
| `payload` | só em `listing.observed` | `{"brand":"VOLKSWAGEN",…}` | JSON específico do provedor |

**Tipos de evento:**

| `type` | Quem publica | Payload | Efeito no worker |
|---|---|---|---|
| `listing.observed` | Scraper (coleta) | `ScrapedVehicle` completo | Adapter traduz → upsert completo |
| `listing.alive` | Checker (HTTP 200) | — | Atualiza só `last_seen_at` (heartbeat) |
| `listing.removed` | Checker (404/410/redirect) | — | Marca `SOLD` com `sold_at = observedAt` |

`externalId` e `observedAt` ficam **fora** do payload para que eventos sem payload (`alive`/`removed`) também sejam processados sem adapter.

**Mensagens inválidas** (campo obrigatório ausente, `provider` sem adapter, JSON que o adapter rejeita) vão para a DLQ — nunca são descartadas em silêncio.

## 2.5 O contrato de provedor

```java
// Única interface específica por provedor
public interface ProviderAdapter {
    String provider();                                          // "webmotors"
    CanonicalListing toCanonical(String payloadJson, int schemaVersion);
}

// Formato comum que o pipeline entende — espelha as colunas de listings (Parte 1, seção 1.4)
public record CanonicalListing(
    String brand, String model,          // preenchidos por provedor estruturado; null em texto livre
    String rawModel,                     // texto original (sempre)
    Integer vehicleYear, String version, String engine, String transmission,
    String state, String city,
    BigDecimal price, Integer mileage, String store, String originalUrl,
    Instant publishedAt,
    Map<String, Object> attributes       // extras do provedor → listings.attributes
) {}
```

- **Provedor estruturado** (Webmotors): devolve `brand`/`model` → o pipeline canoniza e alimenta o catálogo aberto (decisão 9).
- **Provedor de texto livre** (futuro): devolve `brand`/`model` nulos e `rawModel` preenchido → o pipeline usa o normalizador fuzzy contra o catálogo.
- O que depende do formato do provedor (ex.: extrair `engine` de `version`, converter UF) fica **no adapter**. O que é regra de negócio fica **no pipeline**. A limpeza do payload Webmotors campo a campo é a Parte 3.
- `schemaVersion` é repassado ao adapter; enquanto só existir a v1, o adapter rejeita outras versões.

**Novo provedor C = 1 classe `CAdapter` (+ o scraper dele).** Nenhuma mudança no consumer, no pipeline ou no banco.

## 2.6 Confiabilidade do consumo

| Situação | Comportamento |
|---|---|
| Sucesso | `XACK` + `XDEL` |
| Erro permanente (dado inválido, provedor desconhecido) | Copia para `girorapido:events:dlq` (campos originais + `error` + `failedAt`), depois `XACK` + `XDEL` |
| Erro transitório (banco fora, timeout) | Sem ack — mensagem fica no PEL |
| Reprocessamento | Job a cada 1 min: `XAUTOCLAIM` de mensagens pendentes há mais de 5 min e reprocessa |
| Excesso de tentativas | Mais de 5 entregas (contador do próprio PEL) → DLQ |
| Ordem | Um consumidor processa em ordem. Para tolerar eventos fora de ordem (reprocesso, futuros consumidores paralelos), o pipeline ignora atualização com `observedAt` mais antigo que o estado atual — regras em 2.8 |

DLQ é só um stream; inspeção e reenvio manual via `redis-cli` (`XRANGE` / `XADD`). Ferramenta de reenvio só se virar rotina.

## 2.7 Catálogo e classificação

Regra comum a todos os provedores (passo 3 do pipeline). Implementa a seção 1.3.

**Canonização de marca/modelo** — a mesma marca/modelo sempre vira a mesma string, para o catálogo não duplicar entradas:

```
canonicalText(s):
  s = NFKC(s)                         # normaliza formas Unicode equivalentes
  s = removeDiacritics(s)             # CITROËN → CITROEN
  s = s.trim().replaceAll("\\s+", " ")
  s = s.toUpperCase(Locale.ROOT)
  return s                            # mantém hífen e dígitos: HR-V, C 300, MERCEDES-BENZ
```

| Entrada | Saída |
|---|---|
| `"  Volkswagen "` | `VOLKSWAGEN` |
| `"Citroën"` | `CITROEN` |
| `"hr-v"` | `HR-V` |
| `"C  300"` | `C 300` |

**Resolução do modelo:**

```
resolveModel(canon):
  if canon.brand != null && canon.model != null:            # provedor estruturado
      b = canonicalText(canon.brand); m = canonicalText(canon.model)
      if (b, m) não está no cache em memória:
          INSERT INTO vehicle_models (brand, model) VALUES (b, m) ON CONFLICT DO NOTHING
          adiciona ao cache (e à lista do fuzzy)
      return (b, m, b + " " + m)
  else:                                                      # texto livre (futuro)
      entry = fuzzyMatch(canon.rawModel)
      return entry != null ? (entry.brand, entry.model, entry.normalized)
                           : (null, null, "NAO_CLASSIFICADO")
```

- **Cache em memória** carregado no startup (como o `VehicleNormalizer` já faz) evita um `INSERT` por mensagem; o `ON CONFLICT` cobre corrida entre instâncias.
- Entrada nova no catálogo entra **direto na lista do fuzzy** — não precisa de reload.

**Fuzzy para texto livre** (só quando houver 2º provedor) — reaproveitar o algoritmo atual do `VehicleNormalizer` (já testado em `VehicleNormalizerTest`):

1. Limpeza: minúsculas, sem acento, remove tokens de ruído (combustível, câmbio, trims, anos, cilindradas), expande aliases de marca;
2. Match exato marca+modelo → match exato só modelo (mais longo primeiro);
3. Score `0.4 × Levenshtein + 0.6 × Dice(tokens)`, aceita se `≥ 0.80`.

Sugestão de melhoria: detectar a marca primeiro (token presente no conjunto de marcas do catálogo) e só então comparar o modelo **entre os modelos daquela marca**. Reduz falso positivo entre marcas ("ONIX" vs "ONYX") e custo de comparação.

## 2.8 Regras de status do anúncio

Passos 4 e 5 do pipeline. Todo evento é processado numa transação com a linha travada (`SELECT … FOR UPDATE` por `portal + external_id`). Princípio: **o evento mais recente vence; evento velho não desfaz estado novo.**

### `listing.observed` (scraper viu o anúncio no ar)

```
row = SELECT … FOR UPDATE WHERE portal = p AND external_id = id

if row == null:                                      # anúncio novo
    INSERT listing (status ACTIVE, first_seen_at = last_seen_at = observedAt,
                    published_at = canon.publishedAt, campos de canon, attributes)
    INSERT listing_price_history (price, observedAt)
    return

if observedAt < row.last_seen_at:                    # evento atrasado
    backfillPublishedAt(row, canon)                  # único efeito permitido
    return

if row.status == SOLD and observedAt > row.sold_at:  # voltou ao ar → falso positivo ou relistagem
    row.status = ACTIVE; row.sold_at = null; log "reativado"

row.is_ghost = false                                 # visto de novo → deixa de ser ghost
if canon.price != row.price:
    INSERT listing_price_history (canon.price, observedAt) ON CONFLICT DO NOTHING
atualiza campos mutáveis (price, version, engine, transmission, city, mileage, store,
                          original_url, brand/model/normalized_model, vehicle_year)
row.attributes = row.attributes || canon.attributes  # merge JSONB: chave nova entra, existente atualiza
backfillPublishedAt(row, canon)
row.last_seen_at = observedAt
```

```
backfillPublishedAt(row, canon):
    if row.published_at == null and canon.publishedAt != null:
        row.published_at = canon.publishedAt         # corrige o início do pátio
    # se ambos existem e divergem: mantém o existente (republicação não zera o pátio)
```

### `listing.alive` (checker: HTTP 200)

```
row = SELECT … FOR UPDATE ; if row == null: return   # checker só checa o que existe
if observedAt <= row.last_seen_at: return            # atrasado / duplicado
if row.status == SOLD and observedAt > row.sold_at: reativa (como acima)
row.is_ghost = false
row.last_seen_at = observedAt
```

### `listing.removed` (checker: 404/410/redirect)

```
row = SELECT … FOR UPDATE ; if row == null: return
if row.status == SOLD: return                        # idempotente
if observedAt < row.last_seen_at: return             # foi visto vivo depois → ignora
row.status = SOLD; row.sold_at = observedAt
```

### Resumo das transições

```
            observed / alive (mais recente que sold_at)
        ┌──────────────────────────────────────────────┐
        ▼                                              │
   ┌─────────┐   removed (observedAt ≥ last_seen_at) ┌─┴──┐
   │ ACTIVE  │ ─────────────────────────────────────► │SOLD│
   └─────────┘                                        └────┘
   is_ghost: ligado pelo GhostDetectionJob (60 dias sem ver); desligado por qualquer observed/alive
```

**🔶 A definir na implementação:**

| Ponto | Recomendação inicial | Alternativa |
|---|---|---|
| `sold_at` | `observedAt` do checker — erro ≤ intervalo do checker | Ponto médio entre `last_seen_at` e `observedAt` |
| Reativação de SOLD | Sempre reativa e loga | Só reativa se o intervalo for < N dias; acima disso, tratar como novo ciclo de pátio |

## 2.9 Histórico de preço

- Grava na criação e a cada mudança de preço (2.8). `ON CONFLICT DO NOTHING` na PK `(listing_id, observed_at)` torna o reprocessamento idempotente.
- Não alimenta o read model ainda. Usos futuros já viáveis com essa tabela:
  - **% de redução até a venda** por modelo/ano (primeiro preço × último preço dos vendidos);
  - **dias até a 1ª redução de preço**;
  - **sensibilidade a preço**: anúncios que baixaram vendem quantos dias depois?

## 2.10 Métricas em SQL

Implementa exatamente as definições da seção 1.5. Validado em Postgres 16 com o golden dataset abaixo. **Fonte da verdade após a implementação: `GiroEngineJob.INSERT_SQL`** (`apps/worker/.../metrics/GiroEngineJob.java`); o SQL abaixo é a mesma consulta.

**Rodada = `DELETE` + `INSERT … SELECT` na mesma transação.** Como a rodada reconstrói o read model inteiro, não há upsert nem "apagar não atualizados". Leitores do backend continuam vendo a versão anterior até o `COMMIT` (MVCC) — sem janela vazia. Proteção de base vazia: **se o `INSERT` inserir 0 linhas → `ROLLBACK`**.

- `GROUPING SETS` com 4 conjuntos gera, numa só passada: modelo + ano por cidade, modelo + ano na UF (`city = ''`), modelo (todos os anos, `vehicle_year = 0`) por cidade e modelo na UF.
- `percentile_cont(0.5)` dá as medianas; `avg` as médias; `count(*) FILTER (WHERE …)` os contadores.
- Os dois períodos saem de um `CROSS JOIN (VALUES (7), (30))`.

```sql
BEGIN;

DELETE FROM model_market_metrics;

INSERT INTO model_market_metrics (
    normalized_model, vehicle_year, state, city, period_days, brand,
    active_count, new_count, sold_count,
    avg_days_on_lot, median_days_on_lot, median_stock_age_days,
    avg_price_active, median_price_active, avg_price_sold, median_price_sold,
    ranking_score, updated_at)
WITH base AS (                              -- universo elegível (1.5); limites de outlier entram aqui
    SELECT l.normalized_model, l.vehicle_year, l.state, l.city, l.brand,
           l.status, l.price, l.sold_at, l.published_at, l.last_seen_at,
           COALESCE(l.published_at, l.first_seen_at) AS lot_start
      FROM listings l
     WHERE l.is_ghost = false
       AND l.normalized_model <> 'NAO_CLASSIFICADO'
       AND l.vehicle_year IS NOT NULL
       AND COALESCE((l.attributes->>'auction')::boolean, false) = false  -- regra 1: exclui leilão/feirão (metadados)
       AND (l.status = 'ACTIVE' OR l.sold_at >= now() - INTERVAL '30 days')
),
facts AS (                                  -- 1 linha por anúncio por período
    SELECT b.*, p.period_days,
           b.status = 'ACTIVE'                                              AS is_active,
           b.lot_start >= now() - make_interval(days => p.period_days)      AS is_new,
           b.status = 'SOLD'
             AND b.sold_at >= now() - make_interval(days => p.period_days)
             AND b.published_at IS NOT NULL                                 -- regra 2: venda só com data real de publicação
             AND b.sold_at > b.published_at + INTERVAL '4 days'             -- regra 3: anti-feirão (descarta permanência <= 4 dias)
             AND b.sold_at <= b.last_seen_at + INTERVAL '108 hours'         AS is_sold,   -- regra 4: saída detectada até 108 h após o último visto
           EXTRACT(EPOCH FROM b.sold_at - b.published_at) / 86400.0         AS days_on_lot,  -- giro 100% sobre published_at
           EXTRACT(EPOCH FROM now() - b.lot_start) / 86400.0                AS stock_age
      FROM base b
     CROSS JOIN (VALUES (7::smallint), (30::smallint)) AS p(period_days)
),
agg AS (
    SELECT normalized_model, state, period_days,
           CASE WHEN GROUPING(vehicle_year) = 1 THEN 0 ELSE vehicle_year END AS vehicle_year,
           CASE WHEN GROUPING(city) = 1 THEN '' ELSE city END               AS city,
           GROUPING(city)                                                   AS is_state_row,
           MAX(brand)                                                       AS brand,
           count(*) FILTER (WHERE is_active)                                AS active_count,
           count(*) FILTER (WHERE is_new)                                   AS new_count,
           count(*) FILTER (WHERE is_sold)                                  AS sold_count,
           avg(days_on_lot) FILTER (WHERE is_sold)                          AS avg_days,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY days_on_lot) FILTER (WHERE is_sold)   AS median_days,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY stock_age)   FILTER (WHERE is_active) AS median_age,
           avg(price) FILTER (WHERE is_active)                              AS avg_price_active,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY price) FILTER (WHERE is_active)       AS median_price_active,
           avg(price) FILTER (WHERE is_sold)                                AS avg_price_sold,
           percentile_cont(0.5) WITHIN GROUP (ORDER BY price) FILTER (WHERE is_sold)         AS median_price_sold
      FROM facts
     GROUP BY GROUPING SETS (
           (normalized_model, vehicle_year, state, period_days, city),   -- modelo + ano + cidade
           (normalized_model, vehicle_year, state, period_days),         -- modelo + ano, UF inteira
           (normalized_model, state, period_days, city),                 -- modelo (todos os anos) + cidade
           (normalized_model, state, period_days)                        -- modelo (todos os anos), UF inteira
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
 WHERE NOT (is_state_row = 0 AND city IS NULL)       -- anúncio sem cidade só entra na linha da UF
   AND (active_count > 0 OR sold_count > 0);         -- regra de existência de linha (1.5)

-- se o INSERT retornou 0 linhas: ROLLBACK (preserva o read model anterior)
COMMIT;
```

Notas para implementação:

- `now()` é fixo durante a transação — todas as janelas usam a mesma referência.
- `FILTER` funciona com `percentile_cont` (agregado ordenado) e com `GROUPING SETS` no Postgres 16.
- `brand` é funcionalmente dependente de `normalized_model`; `MAX` só satisfaz o `GROUP BY`.
- Os limites de outlier (1.5) entram como condições extras no CTE `base`.
- Volume esperado (dezenas de milhares de linhas em `base`, ×2 períodos) roda em milissegundos com os índices da 1.4. Validar com `EXPLAIN ANALYZE` na rodada real.
- No Java (implementado): `@Transactional` + `JdbcTemplate` para o `DELETE` e o `INSERT` (sem o parser de parâmetros do Hibernate, que conflita com `::`); se o `INSERT` retornar 0, `setRollbackOnly()` e log de aviso.

### Golden dataset (teste de integração do SQL)

Base pequena, montada à mão, com resposta calculada no papel. Referência: `now` = momento do teste. Todas as linhas: `VOLKSWAGEN GOL`, 2017, SP.

| # | Cidade | Status | `lot_start` | `sold_at` | Preço | Papel no teste |
|---|---|---|---|---|---|---|
| 1 | Campinas | ACTIVE | now − 10d | — | 40.000 | ativo e novo em 30d |
| 2 | Campinas | ACTIVE | now − 40d | — | 50.000 | ativo, não é novo |
| 3 | Campinas | SOLD | now − 6d | now − 1d | 42.000 | venda em 7d e 30d, 5 dias de pátio |
| 4 | Campinas | SOLD | now − 35d | now − 25d | 44.000 | venda só em 30d, 10 dias, não é novo |
| 5 | Campinas | SOLD | now − 50d | now − 20d | 46.000 | venda só em 30d, 30 dias, não é novo |
| 6 | (null) | ACTIVE | now − 3d | — | 60.000 | só conta na linha da UF |
| 7 | Campinas | SOLD | now − 1d | now − 2d | 1 | duração negativa → descartado das vendas |
| 8 | Campinas | ACTIVE (ghost) | now − 5d | — | 99.000 | fora do universo |
| 9 | Campinas | SOLD | now − 90d | now − 60d | 30.000 | venda fora da janela → fora |

Resultado esperado — **Campinas, 30 dias:**

| Métrica | Valor | Conta |
|---|---|---|
| `active_count` | 2 | #1, #2 |
| `new_count` | 3 | #1, #3, #7 (`lot_start` nos últimos 30d) |
| `sold_count` | 3 | #3, #4, #5 (#7 descartado) |
| `avg_days_on_lot` | 15,00 | (5 + 10 + 30) / 3 |
| `median_days_on_lot` | 10,00 | |
| `median_stock_age_days` | 25,00 | mediana de (10, 40) |
| `median_price_active` | 45.000 | mediana de (40k, 50k) |
| `avg_price_sold` | 44.000 | (42 + 44 + 46) / 3 |
| `ranking_score` | 0,1500 | 3 / (15 + 5) |

> `new_count` usa só `lot_start`, então o #7 **ainda conta como entrada**. Se a decisão da 1.5 for exigir dado consistente em `is_new`, o esperado passa a ser 2.

**Campinas, 7 dias:** `active_count` = 2, `new_count` = 2 (#3, #7), `sold_count` = 1 (#3), `avg_days_on_lot` = 5,00, `ranking_score` = 1 / (5 + 5) = 0,1000.

**SP (linha `city = ''`), 30 dias:** `active_count` = 3 (#1, #2, #6), `new_count` = 4 (+ #6), `median_price_active` = 50.000 (mediana de 40k, 50k, 60k), vendas iguais às de Campinas.

**Nível modelo:** com um único ano no dataset, as linhas `vehicle_year = 0` são iguais às de 2017. Total: 2 períodos × 2 grãos de ano × (Campinas + UF) = 8 linhas.

**Não deve existir:** linha com `city IS NULL`; nenhuma linha influenciada por #8 ou #9.

Implementado em `apps/worker/src/test/.../metrics/GiroEngineJobIntegrationTest.java`.

> Evite `lot_start`/`sold_at` exatamente em `now − 7d` ou `now − 30d` nas fixtures: o `now()` do teste e o da query diferem em milissegundos e o caso de borda fica instável.

### Checagens de sanidade do read model (após rodada real)

```sql
-- Coerência UF x cidades: UF ≥ soma das cidades
SELECT u.normalized_model, u.vehicle_year, u.state, u.period_days, u.active_count, sum(c.active_count)
  FROM model_market_metrics u
  JOIN model_market_metrics c USING (normalized_model, vehicle_year, state, period_days)
 WHERE u.city = '' AND c.city <> ''
 GROUP BY 1,2,3,4,5 HAVING u.active_count < sum(c.active_count);   -- deve retornar 0 linhas

-- 30d sempre contém 7d
SELECT * FROM model_market_metrics a JOIN model_market_metrics b
 USING (normalized_model, vehicle_year, state, city)
 WHERE a.period_days = 7 AND b.period_days = 30
   AND (a.sold_count > b.sold_count OR a.new_count > b.new_count);    -- deve retornar 0 linhas

-- Reativações (falso positivo do checker) — acompanhar pelo log "reativado"
```

## 2.11 Estrutura de pacotes

```
com.girorapido.worker
├── WorkerApplication
├── ingestion/
│   ├── RedisStreamConsumer        consumo, ack+XDEL, XAUTOCLAIM, DLQ (absorve RedisStreamInitializer)
│   ├── StreamEnvelope             record do envelope v1
│   ├── ListingIngestionService    pipeline fixo (substitui ListingsIngestionJob)
│   ├── CanonicalListing
│   └── provider/
│       ├── ProviderAdapter
│       └── WebmotorsAdapter
├── catalog/
│   └── VehicleCatalogService      catálogo aberto + fuzzy (absorve VehicleNormalizer, LevenshteinHelper)
├── metrics/
│   └── GiroEngineJob              SQL único (remove MetricAccumulator)
├── maintenance/
│   └── GhostDetectionJob          só ghost (substitui ListingRemovalDetectionJob)
├── entity/                        DealerListing, ListingPriceHistory, ModelMarketMetric(+Id), VehicleModel
└── repository/
```

**Removidos:** `RawListingPayload`, `MetricAccumulator`, `TimeToSellCalculator`, `TimeToSellResult`, `markListingsAsSold` e as variáveis `GIRO_AUTO_MARK_SOLD_ENABLED` / `GIRO_REMOVAL_INTERVAL_HOURS` (SOLD passa a vir só do checker via evento).

## 2.12 Impacto no scraper

| Arquivo | Mudança |
|---|---|
| `src/output/redis-output.ts` | Publica envelope v1: `type=listing.observed`, `provider=webmotors`, `payload = JSON.stringify(vehicle)` |
| `src/scraper/scraper.ts` | `observedAt` de cada anúncio = hora em que **a fatia** começou a ser coletada (não o início da execução, que pode ter sido horas antes). É o que vira `last_seen_at` |
| `src/checker/orchestrator.ts` | Pula os anúncios com `last_seen_at` nas últimas 24 h (lido do Postgres, por anúncio). Para os demais, publica `listing.removed` / `listing.alive` no stream em blocos de 100. Ao fim da passada principal, espera 2 min e faz **uma** repescagem só dos que deram erro; quem segue com erro fica para a próxima execução |
| `src/checker/url-verifier.ts` | Antes de concluir `removed`, **confirmar com 2ª requisição** após alguns segundos — evita falso 404 isolado virar venda |
| `src/checker/db.ts` | Fica só com o `SELECT` dos anúncios ativos (checker continua **lendo** o Postgres; não escreve mais) |
| `src/api/detail-api.ts` | **Não cachear erro**: hoje grava `publishedAt = null` permanente no `seen-ids.json` quando o detalhe falha. Cacheando só sucesso, a data é recuperada na coleta seguinte e o worker faz o backfill (2.8) |
| `src/output/backend-output.ts` | Removido (fallback HTTP legado; o backend não tem endpoint de ingestão) |

## 2.13 O que fica de fora (por enquanto)

| Item | Quando entra |
|---|---|
| Vários consumidores em paralelo | Quando o volume exigir; a regra de `observedAt` (2.8) já prepara |
| Ferramenta de reenvio da DLQ | Se reprocessar DLQ virar rotina |
| Adapter de segundo provedor | Quando houver scraper para ele |
| Suporte a `schemaVersion = 2` | Quando o formato mudar |

## 2.14 Plano de implementação

> Executado junto com as demais partes, depois de todas aprovadas.

1. **Envelope e consumer**: `StreamEnvelope`, novo `RedisStreamConsumer` com ack+XDEL, DLQ e job de `XAUTOCLAIM`.
2. **Contrato de provedor**: `ProviderAdapter`, `CanonicalListing`, `WebmotorsAdapter` (limpeza na Parte 3). Confirmar `jackson-databind` no classpath do worker (o starter sem web pode não trazê-lo).
3. **Pipeline**: `ListingIngestionService` com o mapa de adapters, regras de status (2.8) e histórico de preço (2.9).
4. **Catálogo**: `VehicleCatalogService` (2.7).
5. **Métricas**: `GiroEngineJob` com o SQL de 2.10.
6. **Manutenção**: `GhostDetectionJob`; remover código morto listado em 2.11.
7. **Scraper**: mudanças da seção 2.12.
8. **Testes**
   - Integração (Testcontainers, já usado no worker): envelope no Redis → linha em `listings`; provedor desconhecido → DLQ; erro de banco → reprocessado via `XAUTOCLAIM`.
   - Regras de status: sequências de eventos (observed → removed → observed; evento atrasado; removed duplicado) → estado final esperado.
   - SQL de métricas: golden dataset de 2.10.
9. **Verificação ponta a ponta**: `npm run scrape:dry` não publica; coleta real → `XLEN` volta a ~0 após processamento; `XLEN girorapido:events:dlq` = 0; checker → anúncios SOLD aparecem nas métricas no próximo ciclo; checagens de sanidade de 2.10 retornam 0 linhas.

## 2.15 Status da implementação

**Implementado** (passos 1–8 do plano 2.14):

- Worker reorganizado por feature (2.11): `ingestion/` (`StreamEnvelope`, `RedisStreamConsumer`, `ListingIngestionService`, `CanonicalListing`, `provider/ProviderAdapter`, `provider/WebmotorsAdapter`), `catalog/VehicleCatalogService`, `metrics/GiroEngineJob`, `maintenance/GhostDetectionJob`. Código morto removido (2.11).
- `WebmotorsAdapter` no **escopo mínimo**: mapeamento direto, validações obrigatórias (preço, UF, marca/modelo → DLQ) e extração de motor. As demais regras da Parte 3 ficam com o dev de dados.
- `GiroEngineJob` com o SQL de 2.10, incluindo o nível modelo (decisão 32).
- Scraper (2.12): envelope v1, checker publicando eventos com 2ª requisição de confirmação, `detail-api.ts` sem cache de erro, `backend-output.ts` removido (e o campo `backendUrl` da configuração).
- `jackson-databind` declarado explicitamente no `pom.xml` do worker; variáveis `GIRO_REMOVAL_INTERVAL_HOURS` / `GIRO_AUTO_MARK_SOLD_ENABLED` removidas.
- Seed: anúncios de exemplo com `portal = 'webmotors'` (chave do adapter, igual ao que o worker grava).

**Desvios do texto original:**

| Item | Planejado | Implementado | Motivo |
|---|---|---|---|
| Reprocessamento do PEL | `XAUTOCLAIM` | `XPENDING` + `XCLAIM` (a cada 1 min, pendentes há > 5 min) | API disponível no Spring Data Redis 3.3 com contador de entregas por mensagem; mesmo efeito |
| Cache do catálogo | Atualizado na inserção | Atualizado só **após o commit** | Rollback da ingestão deixaria no cache um modelo que não existe no banco (detectado pelos testes) |
| Nível modelo | Fora do escopo | Linhas `vehicle_year = 0` | Decisão 32 (reunião do time) |

**Testes** (`./scripts/test.sh`, 94 testes, todos passando):

- `WebmotorsAdapterTest` — mapeamento, `attributes`, UF, rejeições, extração de motor.
- `VehicleCatalogServiceTest` — fuzzy (antigo `VehicleNormalizerTest`) + catálogo aberto e canonização.
- `ListingIngestionServiceIntegrationTest` — regras de status de 2.8 contra Postgres real.
- `GiroEngineJobIntegrationTest` — golden dataset de 2.10, nível modelo e base vazia.
- `RedisStreamConsumerIntegrationTest` — Redis + Postgres reais: ingestão com ack + `XDEL`, DLQ por provedor desconhecido e por envelope malformado.
- Duas expectativas do antigo `VehicleNormalizerTest` estavam erradas **antes** desta parte (falhavam no commit `c76ccb2`): "elétrico" é token de ruído, e "ONIX PLUS LTZ" é "Onix Plus" (o próprio arquivo tinha um teste afirmando isso). Corrigidas.

**Verificado à parte:** o envelope publicado pelo scraper (TypeScript) foi conferido em um Redis real — campos e formato de `observedAt` iguais aos lidos pelo worker.

**Verificado:** ponta a ponta com a stack no ar (passo 9), junto com a Parte 4 — seção 4.8. Coleta real e checker contra a Webmotors não foram executados (dependem do site externo); o fluxo foi exercitado publicando envelopes no Redis da stack.

---

# Parte 3 — Limpeza do payload Webmotors

> **Natureza desta parte:** **sugestão** para o dev de dados conduzir a implementação do `WebmotorsAdapter`. Os pontos marcados com **🔶** ficam a critério dele, com uma recomendação inicial.
>
> **Escopo:** só a tradução `ScrapedVehicle` (JSON do envelope) → `CanonicalListing`. Catálogo, regras de status, histórico de preço e métricas são regras comuns do pipeline e estão na Parte 2.

## 3.1 Roteiro sugerido de condução

Ordem pensada para validar os dados **antes** de escrever regras:

| # | Etapa | Entregável | Como validar |
|---|---|---|---|
| 1 | **Coletar amostras reais** | ~50 `ScrapedVehicle` reais como fixtures JSON (`npm run scrape:dry` ou `apps/scraper/data/*.json`) cobrindo os casos-limite de 3.5 | Revisão manual |
| 2 | **Perfilar os dados** | Notas: % de nulos por campo, distribuição de preço e km, valores distintos de `version`, `transmission`, `city`, `location` | `jq` sobre os JSONs |
| 3 | **Implementar o adapter** | `WebmotorsAdapter.toCanonical` como **função pura** (sem banco, sem Spring além do `@Component`) | — |
| 4 | **Testar por fixture** | Um teste unitário por caso-limite: fixture JSON → `CanonicalListing` esperado | `./scripts/test.sh` |
| 5 | **Rodada real** | Coleta contra o ambiente de dev | Checagens de qualidade (3.6) |

Regra de ouro: **nada de regra de limpeza sem antes olhar a distribuição real do campo** (etapa 2). Os limites sugeridos abaixo são pontos de partida.

## 3.2 Mapeamento `ScrapedVehicle` → `CanonicalListing`

Função pura: mesmo JSON, mesmo resultado.

| `CanonicalListing` | Origem (`ScrapedVehicle`) | Transformação |
|---|---|---|
| `brand` | `brand` | `trim`; vazio → `null`. A canonização (maiúsculas, sem acento) é feita pelo catálogo (2.7) |
| `model` | `model` | `trim`; vazio → `null` |
| `rawModel` | `brand + " " + model` | Texto original, sem transformação |
| `vehicleYear` | `yearModel` | Inteiro; fora de `[1950, anoAtual + 1]` → `null` + warn |
| `version` | `version` | `trim`; vazio → `null` |
| `engine` | `version` | `extractEngine` (3.4) |
| `transmission` | `transmission` | Vocabulário fechado: `Automática` → `AUTOMATICO`, `Manual` → `MANUAL`; outro → `null` (valor original vai para `attributes.transmissionRaw`) |
| `state` | `location` (já UF) | Validar contra as 27 UFs. Inválido → tentar extrair de `state` (`"São Paulo (SP)"` via `\(([A-Z]{2})\)`); ainda inválido → **rejeita (DLQ)**, pois `state` é obrigatório |
| `city` | `city` | `trim` + espaços simples; vazio → `null`. Mantém acentos e grafia do portal |
| `price` | `price` | `BigDecimal`; `null` ou `<= 0` → **rejeita (DLQ)** |
| `mileage` | `odometer` | Negativo → `null`. 🔶 `0` → `null` (o scraper usa `0` quando não há km) |
| `store` | `sellerName` | `trim`; vazio → `null` |
| `originalUrl` | `url` | Como veio |
| `publishedAt` | `publishedAt` | ISO-8601 → `Instant`. Futuro (> `observedAt` + 1 dia) ou anterior a 2000 → `null` + warn |
| `attributes` | todos os demais | `fipePercent`, `yearFabrication`, `sellerType`, `sellerAdType`, `bodyType`, `color`, `armored`, `vehicleAttributes`, `goodDeal`, `auction`, `longComment`, `zipCode` (CEP do anunciante, 8 dígitos), `neighborhood` (bairro), `transmissionRaw` |

**Rejeitar vs anular:** rejeita (exceção → DLQ) só quando o anúncio fica **inutilizável**: sem preço, sem UF, ou sem marca **e** sem modelo. Campo opcional ruim vira `null` com log — o anúncio ainda conta nas outras métricas.

**`schemaVersion`:** o adapter aceita só `1`; qualquer outra versão é rejeitada.

## 3.3 Validação do `state`

O scraper já extrai a UF (`extractStateAbbr`), mas tem um fallback frágil (`"Rio de Janeiro"` → `"RI"`). O adapter não confia nele:

```
resolveState(payload):
  UFS = {AC, AL, AP, AM, BA, CE, DF, ES, GO, MA, MT, MS, MG, PA, PB, PR, PE, PI, RJ, RN, RS, RO, RR, SC, SP, SE, TO}
  if payload.location ∈ UFS: return payload.location
  m = regex \(([A-Z]{2})\) sobre payload.state      # "São Paulo (SP)"
  if m and m[1] ∈ UFS: return m[1]
  throw InvalidPayload("UF inválida")               # → DLQ
```

## 3.4 Extração de motor (`engine`)

A versão da Webmotors começa com a cilindrada (evidência levantada pelo time em amostras reais do scraper: `1.3 T270 …`, `2.4 16V MULTIAIR …`, `1.0 170 TSI …`).

```
extractEngine(version):
  if version == null: return null
  v = removeDiacritics(version).toUpperCase()
  m = regex ^\s*(\d{1,2})[.,](\d)\b  sobre v
  if m: return m[1] + "." + m[2]               # "1.0", "1.3", "2.0"; "1,6" → "1.6"
  if v contém palavra (ELETRICO | EV | BEV): return "ELETRICO"
  return null                                   # desconhecido — não inventa
```

| `version` | `engine` |
|---|---|
| `1.3 T270 TURBO FLEX S AT6` | `1.3` |
| `2.4 16V MULTIAIR FLEX VOLCANO AT9` | `2.4` |
| `1,6 16V FLEXSTART SENSE` | `1.6` |
| `ELÉTRICO GS` | `ELETRICO` |
| `GT LINE` | `null` |

Não entra na chave das métricas agora (decisão 2); serve ao drill-down futuro.

## 3.5 Casos-limite para as fixtures

- Anúncio sem `publishedAt` (detalhe falhou);
- `publishedAt` no futuro;
- `yearFabrication ≠ yearModel` (2019/2020) — o ano usado é o `yearModel`;
- Versão sem cilindrada (elétrico; "GT LINE") e versão com vírgula ("1,6");
- Cidade com acento e cidade vazia;
- `location` inválida com `state` válido (`"Rio de Janeiro (RJ)"`) e ambos inválidos (→ rejeita);
- `odometer = 0`;
- `transmission` fora de "Automática"/"Manual";
- Marca com hífen/acento (`MERCEDES-BENZ`, `CITROËN`) e modelo com espaço (`C 300`);
- Preço `0` (→ rejeita) e preço muito baixo/alto (passa no adapter; os limites de outlier são da métrica, 1.5).

## 3.6 Checagens de qualidade após rodada real

```sql
-- % sem data de publicação (giro menos confiável)
SELECT round(100.0 * count(*) FILTER (WHERE published_at IS NULL) / count(*), 1) FROM listings;

-- % sem motor identificado
SELECT round(100.0 * count(*) FILTER (WHERE engine IS NULL) / count(*), 1) FROM listings;

-- % sem km, sem cidade, sem câmbio reconhecido
SELECT round(100.0 * count(*) FILTER (WHERE mileage IS NULL) / count(*), 1)      AS sem_km,
       round(100.0 * count(*) FILTER (WHERE city IS NULL) / count(*), 1)         AS sem_cidade,
       round(100.0 * count(*) FILTER (WHERE transmission IS NULL) / count(*), 1) AS sem_cambio
  FROM listings;

-- Câmbios não reconhecidos (candidatos a entrar no vocabulário)
SELECT attributes->>'transmissionRaw', count(*) FROM listings
 WHERE transmission IS NULL GROUP BY 1 ORDER BY 2 DESC;

-- Catálogo: variações de grafia de marca
SELECT brand, count(*) FROM vehicle_models GROUP BY brand ORDER BY brand;
```

E no Redis: `XRANGE girorapido:events:dlq - +` — agrupar os motivos de rejeição; rejeição recorrente com o mesmo motivo indica regra de limpeza a ajustar.

## 3.7 Resumo das decisões do dev

**Status:** Implementado em 08/10/2026 no `WebmotorsAdapter.java` e coberto por testes em `WebmotorsAdapterTest.java`.

| Seção | Decisão | Implementação Adotada |
|---|---|---|
| 3.2 | `odometer = 0` ou negativo | Tratado como `null` (placeholder de ausência de km no portal). |
| 3.2 | Câmbio fora do vocabulário | Vocabulário canônico `AUTOMATICO` / `MANUAL`; valor não-reconhecido vira `null` e é preservado em `attributes.transmissionRaw`. |
| 3.2 | Faixas válidas de `vehicleYear` | Validado na faixa `[1950, anoAtual + 1]`; valores fora viram `null` com log warn. |
| 3.2 | Faixas válidas de `publishedAt` | Validado entre o ano 2000 e no máximo `observedAt + 1 dia`; valores fora viram `null` com log warn. |

## 3.8 Code review da implementação (commit `7a3468e`)

> Revisão do `WebmotorsAdapter` contra as seções 3.1–3.5 e contra as definições de métrica (1.5, 2.10). Os testes não foram executados na revisão.

**Conformidade com a 3.2:**

| Regra | Implementação | Situação |
|---|---|---|
| `odometer` 0/negativo → `null` | `rawMileage <= 0 → null` | OK |
| Câmbio em vocabulário fechado + `transmissionRaw` | `normalizeTransmission` | OK, mas amplia o vocabulário (A3) |
| `yearModel` em `[1950, anoAtual + 1]` | `sanitizeVehicleYear` | OK |
| `publishedAt` entre 2000 e `observedAt + 1d` | `sanitizePublishedAt` | Cumpre a letra; o piso é frouxo (A1) |
| Preço ≤ 0, UF inválida, sem marca e modelo → DLQ | já existiam | OK, testado |
| Campo opcional ruim → `null` + log, sem rejeitar | idem | OK |

**Achados:**

| # | Gravidade | Achado | Ação sugerida |
|---|---|---|---|
| A1 | Alto | O piso de `publishedAt` em 2000 deixa passar datas irreais (ex.: 2008 em seminovo). `published_at` define `lot_start`, então `days_on_lot`/`stock_age` chegam a milhares de dias. O cap `days_on_lot ≤ 365` e os limites de preço de 1.5 (R$ 3 mil a R$ 2 milhões) **não entraram** no CTE `base` do `GiroEngineJob`. `avg_days_on_lot` e `ranking_score` usam média e não resistem a outlier | Piso realista no adapter (ex.: `observedAt − 2 anos`, ou o que o perfilamento indicar) **e** cap de 365 dias + limites de preço no `base`, com caso no golden dataset |
| A2 | Médio | Regras escolhidas sem o perfilamento exigido em 3.1 (sem fixtures reais, sem notas de perfil). Os limites de 1950/2000 são os pontos de partida, sem ajuste. A amostra em `apps/scraper/data` é pequena e só tem câmbio "Automática" | Rodar as consultas de 3.6 numa coleta real e registrar os números aqui |
| A3 | Médio | Vocabulário de câmbio além da doc: `CVT`, `AUT`, `MEC`, `Mecânica` e `*AUTOMATIZAD*`. "Automatizada" é câmbio robotizado; mapeá-lo para `AUTOMATICO` mistura categorias | Mandar `AUTOMATIZAD*` para `transmissionRaw`, ou registrar a decisão em 3.7 |
| A4 | Baixo | `apply()` faz `putAll` nos `attributes` e só troca `transmission` se o novo valor for não nulo: `transmission` e `transmissionRaw` podem divergir ou ficar velhos entre observações. Sem efeito nas métricas hoje | Limpar `transmissionRaw` quando o câmbio passar a ser reconhecido |
| A5 | Baixo | `observedAt` vem de `seenAt` do payload, com fallback em `Instant.now()`, porque o adapter não recebe o `observedAt` do envelope (2.4). Em reprocesso o fallback usa um `now()` mais tardio. `Year.now()` e `Instant.now()` dificultam testes de borda | Passar `observedAt` do envelope ao adapter, ou injetar `Clock` |
| A6 | Baixo | Um `warn` por mensagem: o anúncio com ano ou data inválida loga a cada coleta (~20 mil por rodada) | Nível `debug` ou contador agregado |
| A7 | Baixo | Sem teto de preço: valor ≥ 10¹⁰ estoura `NUMERIC(12,2)` e vira erro transitório, reprocessado até 5 vezes antes da DLQ | Validar o teto no adapter e rejeitar direto |

**Cobertura de testes:**

- **Cobertos:** `odometer` 0/negativo, câmbio (Manual, CVT, exótico), ano fora da faixa, `publishedAt` futuro/antigo e `extractEngine`.
- **Faltam:**
  - Bordas exatas (1950, `anoAtual + 1`, `observedAt + 1d`, 2000-01-01).
  - `odometer` ausente.
  - Cidade vazia (3.5).
  - `Mecânica` e `Automatizado`.
  - Fixtures reais (3.1, passos 1 e 4).

**Pendências antes de tratar a Parte 3 como fechada:** A1 (único achado que muda o resultado do dashboard), perfilamento de A2 e decisão de A3.

---

# Parte 4 — Alinhamento e otimização do backend

## 4.1 Diagnóstico do estado atual

### Endpoints × consumo no frontend

| Endpoint | Quem consome | Situação com o novo schema |
|---|---|---|
| `GET /ranking` (16 parâmetros) | Tabela; de novo com `size=200` para KPIs e matriz | Query inteira reescrita (`CASE WHEN weekly`, `LIKE` de marca e `EXISTS` de cidade/ano deixam de existir). Resposta sem ano, medianas, estoque e entradas |
| `GET /ranking/details` | Modal de detalhe | Chave só `(modelo, UF)`, ignora ano e cidade; recalcula preço médio/mín/máx em Java; devolve **todos** os anúncios ativos, sem limite |
| `GET /ranking/cities` | Dropdown de cidade | `DISTINCT` sobre `listings` inteira (inclusive vendidos) |
| `GET /ranking/brands` | Dropdown de marca | `JOIN` com `vehicle_models` |
| `POST /auth/register`, `POST /auth/login` | Cadastro e login | Funcionam |
| `GET /auth/health` | Healthcheck do `apps/backend/Dockerfile` | Duplica `/actuator/health` |
| Billing | `services/checkout.ts` (stub que sempre devolve `unavailable`) | **Não existe pacote `billing` no backend** — o CLAUDE.md diz que existe |

### Problemas

| # | Onde | Problema | Gravidade | Correção |
|---|---|---|---|---|
| B1 | `SecurityConfig` | `/ranking/**` é `permitAll`: o dado vendido pelo produto é público, sem login. Só a rota do frontend é protegida | Grave | Decisão 26: `/ranking/**` autenticado (4.4) |
| F1 | `utils/matrixUtils.ts` `getPrice` | `avgPrice` nulo → preço de uma tabela fixa (`REFERENCE_PRICES`) ou **R$ 85.000 inventados**. Viola "o dashboard nunca mostra dados inventados" | Grave | Remove `REFERENCE_PRICES` e o fallback; backend não envia ponto sem preço (4.3, 4.5) |
| F2 | `services/api.ts`, `App.tsx` | `'dev-demo-token'` é aceito como token válido que nunca expira. Somado a B1, qualquer um entra no dashboard com dados reais | Grave | Decisão 26: removido de `api.ts` e `App.tsx` (4.5) |
| F3 | `getRankingOverview` (`size=200`) | Com linhas modelo + ano (milhares por UF), KPIs e matriz seriam calculados só sobre as 200 primeiras | Grave após a Parte 1 | Decisão 25: `GET /ranking/overview` (4.3) |
| F4 | `DashboardKpiBar` | "Giro médio" e "preço médio" = média simples das médias dos modelos (modelo com 1 venda pesa igual a um com 100) | Médio | Decisão 25: médias ponderadas no SQL do overview (4.3) |
| F5 | `types/index.ts` `ListingSummary`, `DetailCard` | Backend envia `version` e `transmission`; tipo não declara e tela não mostra | Médio | Tipos e `DetailCard` atualizados (4.5) |
| F6 | `getBrands` | Erro na API → mostra lista fixa `COMMON_BRANDS` (filtro oferece marca sem dado) | Médio | Fallback removido (4.5) |
| F7 | `RankingTable`, `OpportunityMatrix` | Identidade da linha = `brandModel` (usada como `key`, hover e seleção) | Muda com modelo + ano | Chave modelo + ano em tabela, matriz e detalhe (4.5) |
| F8 | `types/index.ts` | `RankingOverviewKpis`, `RankingOverviewResponse`, `MatrixPoint` e a prop `overviewKpis` sem uso (endpoint nunca existiu) | Baixo | Tipos removidos (4.5) |
| B2 | `RankingService.getDetail` | Recalcula preço médio em Java (fere "backend nunca recalcula métricas") | Médio | Decisão 29: métricas lidas do read model |
| B3 | `GET /ranking` | `size` sem limite | Médio | Máximo 100; acima → 400 (4.3) |
| B4 | `GlobalExceptionHandler` | Erro 500 devolve `ex.getMessage()` ao cliente (vaza SQL/classes) | Médio | Mensagem genérica; detalhe só no log (4.4) |
| B5 | `GET /ranking/details` | Lista de anúncios sem limite | Médio | 50 mais baratos + total (4.3) |
| O1 | `Dashboard.tsx` | Cada mudança de filtro = 2 requisições (página + overview de 200 itens) | Baixo | **Atenuado**: continuam 2 requisições, mas o overview traz só KPIs + até 50 pontos. Unificar misturaria paginação com agregados |

**Não corrigidos nesta parte:** billing (decisão 28) e `/auth/health` duplicado (4.6). Cidades e marcas lidas de `listings`/catálogo são corrigidas pela decisão 30.

## 4.2 Decisões tomadas

| # | Decisão | Alternativa descartada | Por quê |
|---|---|---|---|
| 25 | **Novo `GET /ranking/overview`**: KPIs + pontos da matriz, agregados em SQL sobre `model_market_metrics` com os mesmos filtros da tabela | Worker pré-calcula resumo; manter cálculo no front com `size` alto | Uma requisição leve, números corretos e ponderados para UF/cidade/período inteiros, sem mudar o schema da Parte 1 |
| 26 | **`/ranking/**` exige JWT**; remover `'dev-demo-token'` do front | Manter público | Dado do produto pago só para usuário logado; o interceptor de 401 do front já existe |
| 27 | **Tabela mostra por linha (modelo + ano):** giro mediano, preço mediano anunciado, vendas × entradas, estoque + idade do estoque | Manter colunas atuais | Usa as métricas novas da Parte 1; médias ficam no detalhe |
| 28 | **Billing fora da Parte 4**; corrigir o CLAUDE.md | Planejar checkout agora | Foco em ranking/auth; `checkout.ts` continua como fronteira única para quando existir |
| 29 | **Detalhe por chave completa** `(modelo, ano, UF, cidade, período)`; métricas vêm da linha do read model, anúncios limitados | Chave `(modelo, UF)` + cálculo em Java | Coerente com a linha clicada; backend só lê |
| 30 | **Cidades e marcas lidas do read model** | `DISTINCT` em `listings` / `JOIN` no catálogo | Só oferece opção que tem dado no dashboard; consulta numa tabela pequena |
| 31 | **Contrato do período mantido** (`LAST_7_DAYS` / `LAST_30_DAYS` → `period_days`) | Trocar para `7` / `30` na API | Menos mudança no front; o mapeamento fica num `switch` no service |
| 33 | **Alternador "Por ano / Por modelo"**: parâmetro `level=year` (padrão, `vehicle_year <> 0`) ou `level=model` (`vehicle_year = 0`) em `/ranking` e `/ranking/overview`; tabela, matriz e KPIs seguem o mesmo nível | Linha expansível (reunião); nível modelo só no detalhe | Mantém a tabela plana modelo + ano pedida pelo produto e expõe o nível modelo da reunião com um parâmetro só; filtros e ordenação continuam iguais nos dois níveis |
| 34 | **Detalhe com comparativo de anos**: lista os outros anos do mesmo modelo na mesma UF/cidade/período (preço mediano, giro mediano, vendas) | Só métricas + anúncios | Ideia A4 da Parte 5 sem custo: leitura direta do read model |
| 35 | **Defaults**: matriz com top 50 por score; "amostra baixa" com `sold_count < 3`; `size ≤ 100`; detalhe com até 50 anúncios | — | Pontos de partida; ajustáveis sem mudança de contrato |

**Esclarecimento da regra "backend nunca recalcula métricas":** o backend não calcula nada a partir de `listings` (vendas, dias de pátio, preços de mercado). **Agregar o read model** para o overview (somar contagens, ponderar médias) é leitura e está permitido. Medianas não são agregáveis, por isso os KPIs do overview usam médias ponderadas e dizem isso no rótulo.

## 4.3 Contrato da API

Todos os endpoints de `/ranking` exigem `Authorization: Bearer <jwt>`.

### Filtros comuns (`/ranking` e `/ranking/overview`)

| Parâmetro | Obrigatório | Aplica em |
|---|---|---|
| `region` | sim | `state = :region` (validado contra as 27 UFs → 400) |
| `level` | não (padrão `year`) | `year` → `vehicle_year <> 0` (modelo + ano); `model` → `vehicle_year = 0` (todos os anos). Decisão 33. Com `level=model`, `minYear`/`maxYear` são ignorados |
| `city` | não | `city = :city`; ausente → `city = ''` (linha da UF) |
| `period` | não (padrão `LAST_30_DAYS`) | `period_days = 7 \| 30` |
| `search` | não | `normalized_model ILIKE '%…%'` (escape de `% _ \` mantido) |
| `brand` | não | `brand = :brand` |
| `minYear` / `maxYear` | não | `vehicle_year` direto (filtro deixa de ser "existe anúncio do ano") |
| `minDays` / `maxDays` | não | `median_days_on_lot` |
| `minPrice` / `maxPrice` | não | `median_price_active` |
| `minSales` | não | `sold_count >= :minSales` |

### `GET /ranking` — tabela paginada

Parâmetros extras: `sortBy` (`score` padrão, `days`, `price`, `sales`, `new`, `stock`, `age`, `model`, `year`), `sortDirection`, `page`, `size` (**máximo 100** → 400 acima disso).

```json
{
  "content": [{
    "position": 1,
    "normalizedModel": "VOLKSWAGEN GOL", "brand": "VOLKSWAGEN", "vehicleYear": 2017,
    "medianDaysOnLot": 10.0,
    "medianPriceActive": 45000.00,
    "soldCount": 3, "newCount": 3,
    "activeCount": 2, "medianStockAgeDays": 25.0,
    "rankingScore": 0.15
  }],
  "page": 0, "size": 20, "totalElements": 412, "totalPages": 21
}
```

Ordenação padrão: `ranking_score DESC`, desempate `normalized_model, vehicle_year`. Colunas nulas (`median_days_on_lot` sem venda) ficam no final em qualquer direção.

### `GET /ranking/overview` — KPIs e matriz

Mesmos filtros; sem paginação.

```json
{
  "rowCount": 412,
  "activeCount": 3180, "newCount": 1210, "soldCount": 940,
  "weightedAvgDaysOnLot": 18.4,
  "weightedAvgPriceActive": 78250.00,
  "top": { "normalizedModel": "VOLKSWAGEN GOL", "vehicleYear": 2017, "medianDaysOnLot": 10.0 },
  "matrix": [{ "normalizedModel": "...", "vehicleYear": 2017, "medianDaysOnLot": 10.0,
               "medianPriceActive": 45000.00, "soldCount": 3 }]
}
```

```sql
-- KPIs (uma consulta)
SELECT count(*)                                                        AS row_count,
       sum(active_count), sum(new_count), sum(sold_count),
       sum(avg_days_on_lot * sold_count) / nullif(sum(sold_count), 0)       AS weighted_avg_days,
       sum(avg_price_active * active_count) / nullif(sum(active_count), 0) AS weighted_avg_price
  FROM model_market_metrics
 WHERE <filtros comuns>;

-- Matriz: top N por score, só linhas com venda e preço (sem ponto inventado)
SELECT normalized_model, vehicle_year, median_days_on_lot, median_price_active, sold_count
  FROM model_market_metrics
 WHERE <filtros comuns> AND sold_count > 0 AND median_price_active IS NOT NULL
 ORDER BY ranking_score DESC
 LIMIT 50;
```

`top` = primeiro ponto da matriz. 🔶 `N = 50` é ponto de partida; ajustar pela legibilidade do gráfico.

### `GET /ranking/details` — detalhe da linha

Parâmetros: `region`, `model`, `year`, `city` (opcional), `period`.

```json
{
  "normalizedModel": "VOLKSWAGEN GOL", "vehicleYear": 2017,
  "metrics": { "...todas as colunas da linha de model_market_metrics (médias e medianas)..." },
  "priceRange": { "min": 40000.00, "max": 50000.00 },
  "listingsTotal": 2,
  "listings": [{ "store": "...", "price": 40000.00, "mileage": 85000, "version": "1.0 MPI ...",
                 "engine": "1.0", "transmission": "MANUAL", "city": "Campinas",
                 "daysOnLot": 10.0, "originalUrl": "https://..." }]
}
```

- `metrics`: lida da linha do read model. Linha inexistente → 404.
- `priceRange` e `listingsTotal`: um `SELECT min(price), max(price), count(*)` sobre os anúncios ativos da chave. É dado de anúncio, não métrica de mercado.
- `listings`: os **50** mais baratos (`ORDER BY price LIMIT 50`). `daysOnLot` = idade do anúncio (`now − COALESCE(published_at, first_seen_at)`).
- `year = 0` (nível modelo) é aceito: métricas da linha "todos os anos" e anúncios de todos os anos.
- `otherYears` (decisão 34): linhas do mesmo modelo, UF, cidade e período com `vehicle_year <> 0`, ordenadas por ano — `vehicleYear`, `medianPriceActive`, `medianDaysOnLot`, `soldCount`, `activeCount`.

### `GET /ranking/cities` e `GET /ranking/brands`

```sql
SELECT DISTINCT city  FROM model_market_metrics WHERE state = :region AND city <> '' ORDER BY city;
SELECT DISTINCT brand FROM model_market_metrics WHERE state = :region ORDER BY brand;
```

### Auth

Sem mudança de contrato. Ajustes: B4 (500 sem `ex.getMessage()`), e `/ranking/**` sai da lista de `permitAll`.

### Admin (`/admin/**`, só `ROLE_ADMIN`)

Painel no front em `/painel` (login em `/painel/login`, token em chave própria). Login é o `POST /auth/login` normal com a conta ADMIN do banco; lojista recebe 403.

| Rota | Função |
| --- | --- |
| `GET /admin/metrics` | `accounts` (total, ativas, inativas, por plano, pagas x criadas pelo admin, novas 7/30 dias) e `data` (anúncios ativos/fantasma, modelos no ranking, última atualização das métricas e do último anúncio visto). Só leitura. |
| `GET /admin/users?search&page&size` | Contas de lojista (sem ADMIN), mais novas primeiro, `search` = trecho do e-mail, `size` ≤ 100. |
| `POST /admin/users` | `{email, password, plan}`: cria conta ativa e sem prazo, sem Stripe (`subscriptions.source = ADMIN`, ids do Stripe nulos). |
| `PATCH /admin/users/{id}/active` | `{active}`: desativa (status `canceled`) ou reativa. Só conta `source = ADMIN`. |
| `PATCH /admin/users/{id}/plan` | `{plan}`: troca o plano. Só conta `source = ADMIN`. |

Conta paga no Stripe é gerida pelo Stripe: as rotas de ação respondem 400 (`Account managed by Stripe`). Migration `V6`: `users.created_at` e `subscriptions.source` (ids do Stripe passam a aceitar nulo).

## 4.4 Backend — mudanças

| Arquivo | Mudança |
|---|---|
| `ranking/entity/Listing.java` | Colunas da Parte 1: `state` (antes `location`), `brand`, `model`, `engine`, `published_at`, `attributes` (só se algum endpoint ler; senão não mapear) |
| `ranking/entity/ModelMarketMetric(Id).java` | Nova chave `(normalizedModel, vehicleYear, state, city, periodDays)` e colunas novas |
| `ranking/repository/ModelMarketMetricRepository.java` | `findByFilters` reescrito com os filtros de 4.3; `overviewKpis`, `overviewMatrix`, `findDistinctCities`, `findDistinctBrands` |
| `ranking/repository/ListingRepository.java` | `findActiveForDetail(model, year, state, city, Pageable)` + `priceRangeAndCount(...)`; remove `findDistinctCitiesByLocation` |
| `ranking/service/RankingService.java` | Mapeia `PeriodType` → `period_days`; valida UF e `size`; remove o cálculo de preço em Java; monta overview |
| `ranking/controller/RankingController.java` | Novo `GET /ranking/overview`; `details` ganha `year` e `city` |
| `ranking/dto/*` | `RankingItemResponse`, `RankingDetailResponse`, `ListingSummaryResponse` no formato de 4.3; novo `RankingOverviewResponse` |
| `auth/security/SecurityConfig.java` | Remove `/ranking/**` do `permitAll` |
| `config/GlobalExceptionHandler.java` | 500 responde mensagem genérica; detalhe só no log |
| `.claude/CLAUDE.md` | Remove a menção ao pacote `billing` |

Sem nova rota fora de `/ranking` e `/auth`: o proxy do Vite e a `location` do Nginx já cobrem `/ranking/overview`.

## 4.5 Frontend — mudanças

| Arquivo | Mudança |
|---|---|
| `types/index.ts` | `RankingItem`, `RankingDetail`, `ListingSummary` no formato de 4.3; novo `RankingOverview`; remove `RankingOverviewKpis`, `RankingOverviewResponse`, `MatrixPoint` e `COMMON_BRANDS` (se a landing não usar) |
| `services/api.ts` | `getRankingOverview` chama `/ranking/overview`; remove `OVERVIEW_SIZE`; `getBrands` sem fallback; remove `'dev-demo-token'`; `getRankingDetail` envia `year` e `city` |
| `App.tsx` | `ProtectedRoute` sem exceção para token de demonstração |
| `utils/matrixUtils.ts` | Remove `REFERENCE_PRICES` e o fallback de `getPrice` (ponto sem preço não entra na matriz — já filtrado no backend) |
| `components/RankingTable.tsx` | Linha = modelo + ano; chave `${normalizedModel}-${vehicleYear}`; colunas da decisão 27; tag "Amostra baixa" quando `soldCount < 3`; novas opções de ordenação |
| `components/DashboardKpiBar.tsx` | Lê do overview (contagens somadas, médias ponderadas); remove o cálculo local |
| `components/OpportunityMatrix.tsx` | Pontos vêm de `overview.matrix`; identidade modelo + ano |
| `components/DetailCard.tsx`, `MetricCards.tsx` | Métricas da linha (médias e medianas, estoque, entradas × vendas); comparativo de anos (decisão 34); anúncios com versão, motor, câmbio, cidade e idade; "mostrando 50 de N" |
| Filtros do dashboard | Alternador "Por ano / Por modelo" (decisão 33), reaproveitando o padrão visual do `PeriodFilter` |
| `components/FilterToolbar.tsx` | Filtro de ano passa a filtrar a linha (antes: "existe anúncio do ano"); rótulos de giro/preço indicam mediana |
| `pages/Dashboard.tsx` | `selectedModel` vira `{ model, year }`; continuam 2 requisições por filtro (página + overview), mas o overview é pequeno |

## 4.6 O que fica de fora (por enquanto)

| Item | Quando entra |
|---|---|
| Billing (checkout, webhook, plano do usuário) | Parte própria, quando o produto definir planos |
| Drill-down por motor no detalhe | Quando `engine` entrar na chave das métricas (1.6) |
| Gráfico de histórico de preço no detalhe | Quando houver métricas derivadas de `listing_price_history` (2.9) |
| Trocar o healthcheck do `Dockerfile` para `/actuator/health` e remover `/auth/health` | Limpeza opcional; não afeta o produto |
| Cache HTTP / ETag no ranking | Se a latência medida justificar (read model muda a cada 30 min) |

## 4.7 Plano de implementação

> Executado junto com as demais partes, depois de todas aprovadas. Depende da Parte 1 (schema) estar aplicada.

1. **Entidades e repositórios** (4.4), com o golden dataset de 2.10 como base de teste dos filtros.
2. **Service e controller**: filtros comuns num só lugar (usados por `/ranking` e `/ranking/overview`), validação de UF e `size`, novo overview e detalhe.
3. **Segurança**: `/ranking/**` autenticado; mensagem genérica no 500.
4. **Frontend**: tipos → `api.ts` → componentes (4.5). Remover dados inventados (F1, F6) e o token de demonstração (F2) no mesmo passo.
5. **Testes**
   - Backend (`mvn test`): filtros de `/ranking` (cidade → linhas da cidade; sem cidade → linha da UF; ano direto), `size > 100` → 400, UF inválida → 400, `/ranking/**` sem token → 401, overview ponderado bate com cálculo manual, detalhe inexistente → 404.
   - Frontend (`npx tsc --noEmit -p . && npm test`): atualizar `RankingTable.test.tsx`, `Dashboard.test.tsx`, `FilterToolbar.test.tsx` para o novo contrato; teste de que a matriz não renderiza ponto sem preço.
6. **Verificação manual** (backend rebuildado + http://localhost:5173 via Playwright):
   - Sem login → API responde 401 e o front redireciona para `/login`.
   - Trocar estado, cidade e período muda tabela, KPIs e matriz juntos.
   - Linha "Gol 2017" abre o detalhe do mesmo ano/cidade.
   - Ordenação por cada coluna, paginação, hover tabela ↔ matriz, dropdowns de cidade e marca.

## 4.8 Status da implementação

**Implementado** (passos 1–6 do plano 4.7, com as decisões 25–35):

- **Backend**
  - `RankingFilters` (record) recebe os filtros comuns de `/ranking` e `/ranking/overview` direto dos query params; o `RankingService` resolve UF, cidade (`''` = UF), período e nível (`level=model` → `vehicle_year = 0`) em um `MetricQuery`.
  - `ModelMarketMetricRepository.FILTER`: uma única cláusula JPQL reaproveitada pela tabela, pelo overview (somas para médias ponderadas) e pela matriz (top 50 com venda e preço).
  - `/ranking/details` lê a linha do read model (404 se não existir), faixa de preço + total, até 50 anúncios ativos e os outros anos do modelo. Cidades e marcas vêm do read model.
  - Validações → 400: UF, `level`, `sortBy`, `sortDirection`, `size > 100`, valor inválido em filtro (`BindException`). Erro 500 não expõe mensagem interna.
  - `/ranking/**` autenticado; sem token ou token inválido → **401** (`HttpStatusEntryPoint`), não o 403 padrão do Spring Security.
- **Frontend**
  - Tipos e `api.ts` no contrato novo; sem `'dev-demo-token'`, sem preço de referência inventado (`REFERENCE_PRICES`), sem lista fixa de marcas.
  - `SegmentedControl` genérico (reaproveitado pelo `PeriodFilter`) para o alternador "Por ano / Por modelo"; no nível modelo o filtro de ano some.
  - Tabela: modelo + ano (ou "Todos os anos"), giro mediano, preço mediano, vendas × entradas, estoque + idade, tag "Amostra baixa" (`0 < vendas < 3`), ordenação por estoque.
  - KPIs e matriz vêm de `/ranking/overview`; detalhe com métricas novas, comparativo de anos e anúncios com versão, cidade e idade.

**Verificado com a stack no ar** (`down -v` → build sequencial → `up -d` → `seed.sh`):

| Verificação | Resultado |
|---|---|
| Testes | backend `mvn test` (58), worker `./scripts/test.sh` (94), frontend `tsc` + `npm test` (20), scraper `npm run build` — todos passando |
| Boot | Flyway aplicou o V1 novo; `ddl-auto=validate` aceitou as entidades do backend e do worker |
| Envelopes no Redis da stack | `listing.observed` novo → anúncio, catálogo e histórico gravados; `listing.removed` → SOLD; provedor desconhecido → DLQ com motivo; stream volta a 0 |
| 1º ciclo do `GiroEngineJob` | 6.445 linhas (cidade + UF, ano + "todos os anos", 7 e 30 dias), nenhuma `NAO_CLASSIFICADO` |
| Checagens de sanidade (2.10) | UF ≥ cidades, 7d ⊂ 30d e nível modelo = soma dos anos: 0 violações |
| API (curl) | 401 sem token; filtros, nível, ordenação, overview, detalhe, cidades, marcas; 400/404 nos casos inválidos |
| Dashboard (Playwright) | redirecionamento ao login, alternador, KPIs/matriz/tabela, filtro de cidade, ordenação, paginação, hover, detalhe com comparativo de anos; console sem erros |

**Ajuste feito durante a verificação:** o subtítulo do KPI de estoque mostrava a UF mesmo com cidade filtrada; passou a mostrar a cidade.

**Observações (não alteradas):**

- A badge de giro usa o valor exato e o texto mostra o valor arredondado: 15,2 dias aparece como "15 dias · Giro Normal". Comportamento anterior a esta parte.
- ~~Com o seed, cada modelo tinha o mesmo giro em todos os anos (matriz em colunas).~~ **Corrigido no seed:** giro varia por ano (mais novo gira mais rápido) e por grupo modelo + ano + UF (±20%), preço com desvio de ±10% por grupo e ruído assimétrico por anúncio — a matriz fica dispersa nos quatro quadrantes.
- Em telas estreitas a coluna "Estoque" fica no scroll horizontal da tabela.

---

# Parte 5 — Brainstorming: dados em decisões do lojista

> **Natureza desta parte:** banco de ideias para o time avaliar. Nada aqui está aprovado para implementação; as ideias **priorizadas** (5.3) foram as escolhidas na sessão de brainstorming como mais promissoras.

## 5.1 Ponto de partida

O lojista toma quatro decisões o tempo todo:

1. **O que comprar** (qual modelo + ano tem saída na minha cidade?);
2. **Por quanto comprar** (troca, leilão, compra de outra loja);
3. **Por quanto vender** (onde meu preço está em relação ao mercado?);
4. **Quando mexer no preço** (meu carro está encalhando?).

Com as Partes 1–4, o sistema passa a ter por **modelo + ano + cidade + período**: giro (média/mediana), preços anunciado e de saída (média/mediana), estoque, idade do estoque, entradas × vendas — além de, por anúncio, km, versão, motor, loja, histórico de preço e `fipePercent` (em `attributes`).

Legenda de dado: **✅** usa só o que as Partes 1–4 já produzem · **➕** exige dado ou infraestrutura nova.
Esforço: **P** pequeno · **M** médio · **G** grande.

## 5.2 Catálogo completo de ideias

| # | Ideia | Decisão apoiada | Dado | Esforço | Priorizada |
|---|---|---|---|---|---|
| A1 | Avaliador de troca / preço máximo de compra | Por quanto comprar | ✅ | M | ✔ |
| A2 | Lacuna de oferta (vende mais do que entra) | O que comprar | ✅ | P | ✔ |
| A3 | Mercado saturado (entra muito mais do que vende) | O que não comprar | ✅ | P | ✔ |
| A4 | Melhor ano do modelo | O que comprar | ✅ | P | ✔ |
| A5 | Anúncios abaixo do mercado / da FIPE | Por quanto comprar | ✅ | P | ✔ |
| B1 | "Meu estoque" automático (anúncios da loja via `store`) | Todas sobre o próprio estoque | ✅ + vínculo usuário → loja | M | — |
| B2 | Posição de preço (percentil no mercado) | Por quanto vender | ✅ | P | ✔ |
| B3 | Alerta de encalhe (meu carro × mediana de giro) | Quando mexer no preço | ✅ (depende de B1) | P | — |
| B4 | Efeito da redução de preço sobre o giro | Quando/quanto baixar | ✅ (semanas de histórico) | M | ✔ |
| B5 | Desconto médio até a venda | Margem de negociação | ✅ (histórico) | P | ✔ |
| B6 | Impacto da quilometragem no preço | Por quanto comprar/vender | ✅ | M | ✔ |
| C1 | Custo do capital parado | Quando mexer no preço | ✅ + estoque do lojista | P | ✔ |
| C2 | Mix ideal do pátio para um orçamento | O que comprar | ✅ | M | ✔ |
| D1 | Tendência (giro acelerando/desacelerando) | O que comprar | ➕ snapshot diário das métricas | M | ✔ |
| D2 | Ranking de concorrentes na cidade | Posicionamento | ✅ | M | — |
| D3 | Watchlist + alertas | Todas (proativo) | ➕ watchlist + e-mail/push | G | ✔ |
| D4 | Resumo semanal por e-mail | Todas (proativo) | ➕ e-mail | M | ✔ |
| D5 | Sazonalidade (melhor mês para comprar/vender) | Quando comprar/vender | ➕ meses de histórico | G | ✔ |

## 5.3 Ideias priorizadas

### Comprar

**A1 — Avaliador de troca / preço máximo de compra**
- **Pergunta do lojista:** "Me ofereceram um Gol 2017 com 90 mil km na troca. Quanto posso pagar?"
- **Entrada:** modelo, ano, km, cidade; margem alvo (%) e custo de preparo (R$), salvos como preferência do usuário.
- **Saída:** faixa de saída (P25–P75 do preço dos vendidos do grupo), giro mediano esperado, ajuste por km (B6) e **preço máximo de compra** = mediana de saída ajustada por km − margem − preparo.
- **Onde calcular:** backend lê a linha do read model + curva de km (B6). Faixa P25–P75 exige novas colunas em `model_market_metrics` (já previsto em 1.6).
- **Cuidado:** com `sold_count < 3` mostrar "amostra baixa" e não sugerir preço máximo.

**A2 + A3 — Lacuna de oferta / mercado saturado**
- **Pergunta:** "O que está faltando no mercado da minha cidade? O que está sobrando?"
- **Cálculo:** razão `sold_count / new_count` no período. > 1 com estoque baixo = **lacuna** ("compre"); < 0,5 com `median_stock_age_days` alto = **saturado** ("evite").
- **Onde:** filtro/ordenação extra sobre `model_market_metrics` (já tem tudo). Pode virar um selo na própria tabela.
- **Cuidado:** exigir volume mínimo (ex.: `sold_count + new_count ≥ 5`) para não rotular por ruído.

**A4 — Melhor ano do modelo**
- **Pergunta:** "Vale mais comprar Corolla 2017 ou 2019?"
- **Cálculo:** para um modelo, todas as linhas de ano lado a lado: preço mediano, giro mediano, vendas. Destaque do ano com melhor `ranking_score` por real investido.
- **Onde:** consulta simples ao read model filtrando `normalized_model`; vira uma aba no detalhe.

**A5 — Anúncios abaixo do mercado / da FIPE**
- **Pergunta:** "Tem alguém anunciando barato que eu possa comprar?"
- **Cálculo:** anúncios ativos com `price ≤ (1 − X%) × median_price_active` do grupo, ou `attributes.fipePercent` abaixo de um limite.
- **Onde:** consulta `listings JOIN model_market_metrics` (comparação, não recálculo). X configurável.
- **Cuidado:** preço muito abaixo pode ser erro de digitação ou golpe — mostrar como "verifique", nunca como "oportunidade garantida". Hoje o scraper coleta só lojas (PJ); compra de particular exigiria `sellerType = ALL`.

### Precificar

**B2 — Posição de preço**
- **Pergunta:** "Meu Gol 2017 a R$ 48 mil está caro?"
- **Entrada:** modelo, ano, cidade, preço (manual, já que B1 não foi priorizada).
- **Cálculo:** percentil do preço entre os anúncios ativos do grupo + comparação com mediana de saída.
- **Onde:** backend com `percent_rank` sobre os anúncios ativos do grupo, ou percentis pré-calculados no read model.

**B4 + B5 — Efeito da redução de preço / desconto até a venda**
- **Pergunta:** "Se eu baixar 5%, vendo quanto mais rápido? Quanto o mercado costuma ceder?"
- **Cálculo (B5):** por grupo, `(primeiro preço − último preço) / primeiro preço` dos vendidos no período, a partir de `listing_price_history`.
- **Cálculo (B4):** dias entre a redução de preço e a venda, por faixa de redução (0–3%, 3–7%, > 7%).
- **Onde:** worker, como colunas novas no read model (`avg_discount_to_sale`, etc.).
- **Dependência:** semanas de histórico acumulado. **A tabela de histórico (Parte 1) já começa a acumular desde o primeiro deploy.**

**B6 — Impacto da quilometragem**
- **Pergunta:** "Quanto vale cada 10 mil km a mais neste modelo?"
- **Cálculo:** regressão linear simples `preço ~ km` por modelo + ano (UF), sobre anúncios ativos e vendidos; guardar inclinação e intercepto. Postgres tem `regr_slope` / `regr_intercept` nativos.
- **Onde:** worker, no mesmo ciclo do `GiroEngineJob`, em tabela própria ou colunas no read model.
- **Cuidado:** só publicar com amostra mínima (ex.: ≥ 15 anúncios com km) e `regr_r2` razoável; km = 0 já é `null` (Parte 3).

### Capital e operação

**C1 — Custo do capital parado**
- **Pergunta:** "Quanto o meu estoque parado está me custando?"
- **Entrada:** como B1 não foi priorizada, o lojista **informa o próprio estoque** (lista simples: modelo, ano, preço de compra, data de entrada) e a taxa de juros mensal.
- **Cálculo:** Σ (preço × taxa × dias no pátio / 30) para carros acima da mediana de giro do grupo.
- **Dependência:** tabela de estoque do lojista (nova). Se B1 for reavaliada, essa entrada vira automática.

**C2 — Mix ideal do pátio**
- **Pergunta:** "Tenho R$ 500 mil. Que combinação de carros compro para girar mais rápido?"
- **Cálculo:** problema da mochila simplificado: escolher linhas (modelo + ano) com melhor `ranking_score` por real de `median_price_active`, respeitando orçamento e diversificação (máx. N unidades por linha, limitado por `sold_count` do período para não sugerir mais do que o mercado absorve). Heurística gulosa por score/preço basta.
- **Onde:** backend sobre o read model (consulta + algoritmo guloso em memória sobre poucas centenas de linhas).

### Mercado

**D1 — Tendência**
- **Pergunta:** "Esse modelo está esquentando ou esfriando?"
- **Dado novo:** tabela `model_market_metrics_daily` com uma cópia diária da linha da UF (`city = ''`) de cada modelo + ano — o worker grava ao fim do primeiro ciclo do dia.
- **Cálculo:** variação do giro mediano e de `sold_count` (30d) frente a 7/14/28 dias atrás; seta ↑/↓ na tabela.
- **Recomendação:** **criar o snapshot cedo**, mesmo antes da tela — tendência e sazonalidade (D5) só existem com histórico acumulado.

**D3 + D4 — Watchlist, alertas e resumo semanal**
- **Pergunta:** "Me avise quando algo relevante mudar no que me interessa."
- **Dado novo:** tabela `watchlist (user_id, normalized_model, vehicle_year, state, city)`; serviço de e-mail.
- **Gatilhos sugeridos:** mudança de tendência (D1), entrada em lacuna/saturação (A2/A3), anúncio abaixo do mercado (A5) num modelo observado.
- **Resumo semanal:** top 5 de cada categoria (lacunas, saturação, maiores altas de giro) na cidade do usuário.
- **Onde:** job agendado novo (worker ou backend) — decisão de arquitetura a tomar quando for implementar.

**D5 — Sazonalidade**
- **Pergunta:** "Qual o melhor mês para comprar/vender SUV?"
- **Dado:** snapshots de D1 por vários meses (idealmente 12+).
- **Cálculo:** giro e preço médios por mês do ano, por modelo ou categoria (carroceria em `attributes.bodyType`).
- **Prazo:** só gera valor após um ciclo anual de dados.

## 5.4 Sugestão de ordem para o time avaliar

| Onda | Ideias | Por quê |
|---|---|---|
| **Começar a acumular já** | Snapshot diário (base de D1/D5); histórico de preço (já na Parte 1) | Custo baixo e o valor depende de tempo — cada semana sem gravar é dado perdido |
| **1 — dados prontos, esforço P** | A2 + A3, A4, A5, B2 | Usam só o read model/listings das Partes 1–4; entregam valor logo após o novo dashboard |
| **2 — esforço M** | A1, B6, C2, B4 + B5 | Exigem cálculo novo no worker ou entrada do usuário; B4/B5 quando houver semanas de histórico |
| **3 — infra nova** | C1 (estoque do lojista), D1, D3 + D4, D5 | Tabelas novas, e-mail, meses de histórico |

## 5.5 Ideias não priorizadas (para reavaliação)

| Ideia | Observação |
|---|---|
| **B1 — "Meu estoque" automático** | Reavaliar: torna C1 e B2 automáticos (sem digitação) e habilita B3. Custo principal é o vínculo usuário → nome da loja na Webmotors |
| **B3 — Alerta de encalhe** | Depende de B1 |
| **D2 — Concorrentes na cidade** | Dado já existe (`store`); avaliar sensibilidade comercial de expor nomes de lojas |

## 5.6 Cuidados gerais

- **"Vendido" significa "saiu do ar"** (Parte 2): toda ideia baseada em venda herda essa limitação — vale um texto de ajuda no dashboard.
- **Amostra mínima em tudo**: nenhuma recomendação ("compre", "preço máximo", "baixe X%") com amostra abaixo do limite; mostrar o número em vez da recomendação.
- **Sem dado inventado**: se faltar base, a tela diz "sem dados suficientes" — mesma regra do dashboard atual.
- **Onde calcular**: estatística de mercado nova vai para o worker (read model); o backend só lê, compara ou agrega (esclarecimento da Parte 4, seção 4.2).


---

# Parte 6 — Oportunidades de compra de particular (OLX)

O lojista vê anúncios de **particular** dos modelos que mais giram, ordenados pela margem bruta estimada: `preço FIPE da versão − preço do anúncio`. Regras que não mudam: particular **nunca** entra no giro (`model_market_metrics`); não guardamos nome nem telefone do anunciante (contato só pelo link); nada de dado inventado na tela; o custo de proxy cresce com a lista de alvos, nunca com o tamanho do mercado.

## 6.1 Fluxo

```
worker  PrivateTargetsJob (seg 05:00) ──► private_targets (top 30 modelo + ano por UF em OLX_UFS)
scraper olx:busca (seg 06:00) ── lê private_targets ── XADD provider=olx ──► Redis Stream ──► worker PrivateListingService ──► private_listings
scraper olx:verifica (a cada 2 dias) ── lê private_listings ── alive / removed ──► (mesmo stream)
worker  OpportunityPricingJob (diário 07:00) ── preço FIPE da versão ──► private_listings.reference_price
backend GET /ranking/opportunities[/models|/cities|/brands] ── lê private_listings ⨝ private_targets
```

Tabelas separadas de `listings`: `GiroEngineJob`, `GhostDetectionJob`, o checker e o enricher só leem `listings`, então a regra "particular não entra no giro" vale por construção. O worker continua sendo o único escritor.

## 6.2 Banco (V3 e V4, no backend)

- `private_targets` (`state`, `normalized_model`, `vehicle_year`, `rank`, `selected_at`): substituída inteira toda semana.
- `private_listings`: 1 linha por anúncio (`external_id` = `listId` da OLX), com versão (`vehicle_model` da OLX), motor, câmbio, UF, cidade, bairro, preço, preço antigo, km, URL, `published_at`, `first_seen_at`, `last_seen_at`, `status` (ACTIVE/REMOVED), `image_url`, `attributes` (JSONB: `hasAuction`, `isSettled`, `fuel`, `ddd`) e os campos de referência (`reference_price`, `reference_mileage`; `reference_count` não é mais usado).

## 6.3 Envelope (provider `olx`)

| `type` | Quem publica | Payload | Efeito |
|---|---|---|---|
| `listing.observed` | `olx:busca` | anúncio enxuto da busca (só `listId`, `url`, preço, `date`, 1 foto, `locationDetails` e 9 propriedades) | upsert em `private_listings` se casar com um alvo |
| `listing.alive` / `listing.removed` | `olx:verifica` | — | `last_seen_at` / `REMOVED` |
| `search.completed` | `olx:busca`, depois dos `observed` do alvo | `{state, normalizedModel, vehicleYear, listIds}` | apaga os anúncios do alvo que não voltaram na busca (tabela rotativa) |

Busca que falha em todas as tentativas **não publica nada**: os anúncios da semana anterior ficam e o verificador continua tirando os que saem do ar.

## 6.4 Worker

- `OlxAdapter`: traduz o anúncio (rejeita `professionalAd = true`; km 0 vira nulo; `hasAuction`/`isSettled` só são gravados, como booleanos, quando o anúncio traz a propriedade).
- `PrivateListingService`: acha o modelo no catálogo **só leitura** (`VehicleCatalogService.matchByVersion`: o nome do modelo abre a versão da OLX; o mais específico vence, "Onix Plus" não vira ONIX) e só guarda o que casa com um alvo da semana. Particular não cria modelo novo.
- `PrivateTargetsJob`: top N por `ranking_score` (linha da UF, 30 dias, ano > 0, score > 0). Sem candidatos, não troca nada. Roda também 5 min após o boot se a tabela estiver vazia.
- `OpportunityPricingJob`: `reference_price` = **preço FIPE da versão** (API pública da Parallelum, sem tabela nova; cache em memória). O nome da OLX casa com um modelo FIPE quando os dois têm o mesmo conjunto de termos (sem acento, ordem, portas e "flex") e o modelo é único na marca; o ano e o combustível escolhem o código de ano. Sem casamento certo, `reference_price` fica nulo e o anúncio **fica fora da lista** (nunca se usa média de modelo + ano). Se a FIPE cair ou der 429, a rodada para e o que não foi tratado fica como estava. `reference_mileage` = km mediana das vendas das lojas (modelo + ano + UF, 30 dias, mínimo 3 vendas), só para comparação.

## 6.5 Scraper

- `olx:busca` (`src/olx/busca.ts`): busca `"<marca> <modelo> <ano>"` em minúsculo com `f=p` (só particular), 1 página (50 anúncios) por alvo; só roda se a lista for da semana atual (`--ignorar-semana` libera teste manual); teto `OLX_MAX_REQUISICOES`; 403 troca de IP e tenta de novo (`OLX_MAX_TENTATIVAS`).
- `olx:verifica`: confere a URL dos ACTIVE de alvos da semana, pulando quem a busca viu há menos de 24 h. 200 = no ar; 404/410 = removido (confirmado por 2ª requisição); 403/erro não publica nada. Lê só o status e fecha a conexão antes do corpo (~800 KB), `fetchStatusOnly` em `checker/url-verifier.ts`.
- Os anúncios vêm no HTML, em vários `self.__next_f.push`; `parser.ts` concatena e recorta `{"ads":[...]}`. Página sem esse payload é falha, nunca "busca sem anúncios".

## 6.6 API (contrato)

`GET /ranking/opportunities` (JWT + assinatura ativa) aceita `region`, `city`, `brand`, `search`, `page`, `size`; com `model` e `year` juntos devolve todos os anúncios do alvo. Ordem: maior margem em R$.

- Entra na lista: ACTIVE, de um alvo da semana, visto há menos de `OLX_FRESCOR_HORAS` (96), com `reference_price` e desconto ≥ `OPPORTUNITY_MIN_DISCOUNT_PERCENT` (10%). Com um modelo selecionado, sem corte de desconto.
- `verify = true` quando o desconto passa de `OPPORTUNITY_VERIFY_DISCOUNT_PERCENT` (35%): o anúncio continua na lista, com o selo "Verifique" (pode ser golpe ou erro de digitação). Leilão e "não quitado" são só sinalizados.
- Item: `externalId`, `normalizedModel`, `brand`, `vehicleYear`, `version`, `price`, `oldPrice`, `referencePrice` (FIPE), `marginValue`, `marginPercent`, `verify`, `mileage`, `referenceMileage`, `city`, `neighborhood`, `state`, `publishedAt`, `firstSeenAt`, `lastSeenAt`, `imageUrl`, `hasAuction`, `isSettled`, `medianDaysOnLot`, `rank`, `url`. Podem vir nulos: `oldPrice`, `mileage`, `referenceMileage`, `publishedAt`, `imageUrl`, `hasAuction`, `isSettled`, `medianDaysOnLot`.
- Resposta: `content`, `page`, `size`, `totalElements`, `totalPages`, `covered` (`false` = a UF não tem alvos, diferente de "sem oportunidade agora").
- `GET /ranking/opportunities/models?region=&city=`: top 30 da semana com `opportunityCount`, `bestMargin`, `medianDaysOnLot` e `noReference` (tem anúncios, mas nenhum com preço FIPE).

## 6.7 Medições (08/11/2026, busca real em SP, 227 anúncios de particular)

- A margem sobre a FIPE é comparável à margem sobre a saída das lojas: a mediana do preço das lojas em relação à FIPE é 100% (vendidos e ativos do Polo 2025 em SP); nas faixas abaixo de R$ 100 mil as lojas vendem de 3% a 7% acima, então a margem dessas faixas fica um pouco subestimada.
- O `vehicle_model` da OLX **não** está no padrão FIPE: casamento por termos com a FIPE, em anúncios com referência única: Polo 2025 92%, HB20 2021 100%, Corolla 2020 56%, Onix 2022 32%, Gol 2017 0%. Onde há diferença de nome de acabamento (ex.: "Onix Hatch Premier" × "ONIX HATCH 1.0 12V TB"), o anúncio fica sem referência.
- O `date` do anúncio da OLX é a publicação; o último bump vem em `lastBumpAgeSecs` (em todos os 24 anúncios com bump, o bump é mais recente que `date`).
- Bairro vem em `locationDetails.neighbourhood`.
- Custo de uma busca: ~1,6 MB por página (a OLX não comprime o HTML).

## 6.8 Limites conhecidos e riscos

- Cobertura do preço FIPE é parcial e varia por modelo (6.7); melhorar o casamento é tarefa à parte.
- A busca traz só a página 1 (50 anúncios) por alvo; o Polo 2025 em SP tem 129 anúncios de particular.
- Termos de uso da OLX: a coleta depende de rotacionar IP para passar do Cloudflare; decisão de negócio/jurídica antes de ligar os crons em produção.
- Foto: a OLX responde 403 quando a imagem é pedida com `Referer` de outro site; a tela mostra o ícone quando a foto falha.
- Loja anunciando como particular: `professionalAd` e `f=p` filtram o que a OLX identifica; o resto o lojista avalia (selo "Verifique", leilão e "não quitado" ajudam).
