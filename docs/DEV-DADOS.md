# Dev de Dados — Análise e limpeza do pipeline Scraper → Worker

Guia técnico para quem vai tratar os dados que chegam ao Worker e montar as tabelas que o dashboard consome.

**Fontes de verdade (somente leitura):**
- Schema: `apps/backend/src/main/resources/db/migration/V1__initial_schema.sql`. Não altere esse arquivo. Toda mudança de schema vira uma nova `V{n}`.
- Consumo: `apps/frontend/src/types/index.ts` e `apps/frontend/src/services/api.ts`, por meio de `RankingService` no backend.

---

## 1. Cenário atual (levantado em 2026-10-01)

### 1.1 Fluxo real

```text
Webmotors /api/search/car (listagem, 47/pág)      ─┐
Webmotors /api/detail/car (CreatedDate, só novos) ─┤→ scraper (Node) → data/*.json (cópia local)
                                                   └→ XADD girorapido:events (13 campos string)
                                                            ↓
Worker: RedisStreamConsumer → ListingsIngestionJob → VehicleNormalizer → UPSERT listings
Worker: GiroEngineJob (2 min após o boot, depois a cada 30 min) → model_market_metrics (read model)
Worker: ListingRemovalDetectionJob (a cada 6 h) → is_ghost (o auto-SOLD fica desligado)
scraper/src/checker (processo separado) → status=SOLD, sold_at=NOW() via /api/detail 404 ou redirect
Backend (somente leitura) → /ranking, /ranking/details, /ranking/cities, /ranking/brands → React
```

### 1.2 Estado do ambiente local

| Item | Valor | Implicação |
|---|---|---|
| `listings` | 4204 linhas: 4190 com `portal='Seed'` e 14 `WM-*` | **100% seed.** Os `WM-*` também vêm do `seed.sql`. Nenhum dado real foi ingerido ainda. |
| `vehicle_models` | 86 modelos | Esse catálogo define o universo do ranking. |
| Stream `girorapido:events` | 27 mensagens de teste (`ORDER_CREATED`…), 2 no PEL | O stream tem lixo de teste, e nada reprocessa o PEL (ver P9). |
| `scraper/data/*.json` | 2 arquivos com 5 veículos cada | Pouca amostra. Rode o scraper para gerar volume antes de analisar. |

**Primeiro passo obrigatório:** toda análise deve excluir `portal = 'Seed'` e `external_id LIKE 'WM-%'`, ou ser feita em uma base sem seed.

### 1.3 Contrato Scraper → Worker (campos do stream)

| Campo Redis | Origem no Webmotors | Coluna `listings` | Validação atual no Worker |
|---|---|---|---|
| `externalId` | `UniqueId` | `external_id` | obrigatório |
| `portal` | constante `"Webmotors"` | `portal` | obrigatório |
| `brand` + `model` | `Make.Value` + `Model.Value` | `normalized_model` (via normalizer) | nenhuma; o normalizer devolve `NAO_CLASSIFICADO` |
| `price` | `Prices.Price` | `price` | obrigatório, `BigDecimal` |
| `location` | `extractStateAbbr(Seller.State)` | `location` | obrigatório, sem domínio |
| `city` | `Seller.City` | `city` | `""` vira `""` (não `null`) |
| `seenAt` | horário de **início** da rodada | `last_seen_at` / `first_seen_at` | obrigatório, `Instant.parse` |
| `publishedAt` | `detail.CreatedDate` | `first_seen_at` (se presente) | inválido vira `null` |
| `store` | `Seller.FantasyName` | `store` | nenhuma |
| `mileage` | `Odometer` (0 vira `""`) | `mileage` | int ou `null` |
| `vehicleYear` | `YearModel` | `vehicle_year` | int ou `null` |
| `originalUrl` | slug montado | `original_url` | nenhuma |

**Coletados pelo scraper e descartados no stream** (estão em `data/*.json`): `version`, `yearFabrication`, `fipePercent`, `sellerType`, `sellerAdType`, `bodyType`, `transmission`, `color`, `armored`, `vehicleAttributes`, `goodDeal`, `auction`, `longComment`. Eles são úteis para deduplicação (seção 3, passo 5). Para persisti-los é preciso uma nova migration.

### 1.4 O que o frontend consome e de onde vem

| Campo da UI | Coluna / cálculo | Regra de limpeza que o afeta |
|---|---|---|
| `brandModel` | `model_market_metrics.normalized_model` | normalização de modelo (P1, P2) |
| `avgDaysOnMarket` | `average_days_on_lot_{7d,30d}` = média de `sold_at - first_seen_at` | P3, P4, P5, P6 |
| `salesVolume` | `sold_last_{7,30}_days` | P5, P6 (relist e remoção contam como venda) |
| `avgPrice` (ranking) | `avg_price` = ativos + vendidos em 30d | P8 (outliers), P10 |
| `avgPrice/min/max` (detalhe) | calculado no backend **só com ativos** | P10 (diverge do ranking) |
| `listings[]` (detalhe) | `store, price, mileage, vehicle_year, original_url` | P8 |
| filtro `city` | `listings.city =` igualdade exata | P7 |
| filtro `brand` | prefixo `normalized_model LIKE 'BRAND %'` | P1 |
| filtro `minYear/maxYear` | `listings.vehicle_year` (ativos) | — |
| filtro `region` | `location` (UF) | P7 |

---

## 2. Problemas encontrados (priorizados)

| # | Severidade | Problema | Onde |
|---|---|---|---|
| **P1** | Alta | `clean()` remove tokens só numéricos. `PEUGEOT 208`, `2008` e `3008` viram todos `"peugeot"` e o match exato pega o primeiro do catálogo. Os três modelos colapsam em um só. O mesmo vale para qualquer modelo numérico que venha a entrar no catálogo. | `VehicleNormalizer.clean` |
| **P2** | Alta | `NAO_CLASSIFICADO` não é filtrado no `GiroEngineJob`, então aparece como linha do ranking. O texto bruto também não é persistido, o que impede auditar o que falhou. | `GiroEngineJob.aggregate` |
| **P3** | Alta | `first_seen_at` mistura duas semânticas: `CreatedDate` do portal ou primeira vez visto. Se o detalhe falhar, o `null` fica em cache **para sempre** (`seen-ids.json`), e `updateFrom` nunca corrige `first_seen_at`. | `detail-api.ts`, `DealerListing.updateFrom` |
| **P4** | Média | `CreatedDate` sem timezone (`"2026-09-03T19:38:03.17"`) é interpretado no fuso **do processo Node**. Fora de `America/Sao_Paulo`, isso gera um viés de ±3 h. | `normalizeDate` |
| **P5** | Alta | `sold_at = NOW()` do checker. A precisão é a frequência do checker, e qualquer 404 ou redirect vira "venda" (anúncio expirado, plano vencido, loja que trocou de anúncio). | `checker/orchestrator.ts` |
| **P6** | Alta | Relist: o mesmo carro republicado ganha um novo `UniqueId`. O resultado é um SOLD falso (dias de pátio curtos) e um ACTIVE novo, o que infla `salesVolume` e derruba `avgDaysOnMarket`. | ausência de deduplicação entre IDs |
| **P7** | Média | `extractStateAbbr` usa como fallback as 2 primeiras letras (`"Rio de Janeiro"` → `"RI"`). `city` não é normalizada (acento, caixa, espaços) e o filtro é igualdade exata. | `utils/state.ts`, ingestão |
| **P8** | Média | Não há tratamento de outliers de preço e km (preço placeholder, km 0 ou 999999). `avg_price` é média aritmética. | `MetricAccumulator` |
| **P9** | Média | Mensagens com erro diferente de `IllegalArgumentException` ficam no PEL e **nunca** são reprocessadas: o container lê só `lastConsumed` e não há XAUTOCLAIM. Mensagens fora de ordem sobrescrevem `last_seen_at` com valor mais antigo. | `RedisStreamConsumer`, `updateFrom` |
| **P10** | Baixa | `avg_price` do ranking (ativos + vendidos) ≠ `avgPrice` do detalhe (só ativos). O mesmo modelo mostra dois preços médios. | Worker vs `RankingService` |
| **P11** | Info | Viés de população: `maxPrice=150000`, `sellerType=PJ`, `maxItems=20000` com `displayOrder=1` (relevância). Páginas que falham são puladas. A ausência de um anúncio em uma rodada **não** prova venda. | `input.json`, `listing-api.ts` |
| **P12** | Info | O `LOW_SAMPLE_THRESHOLD=3` existe em `TimeToSellResult`, mas o `GiroEngineJob` não o usa. Um modelo com 1 venda entra no ranking em pé de igualdade. | `GiroEngineJob` |

---

## 3. Passo a passo: análise e limpeza

Ordem pensada para que cada etapa alimente a seguinte. As etapas 1 a 4 são **análise offline** sobre os JSON do scraper (camada bruta). As etapas 5 a 10 são **regras** a implementar ou validar no Worker.

### Passo 0: montar a camada bruta para análise

O scraper já grava cada rodada completa em `apps/scraper/data/{ts}_{UF}_{n}.json`, com **todos** os campos, inclusive os descartados no stream. Use esses arquivos como camada bronze. Rode o scraper algumas vezes, em dias diferentes, para ter série temporal.

```sql
-- DuckDB: uma linha por (rodada, anúncio)
CREATE TABLE raw AS
SELECT *, regexp_extract(filename, '(\d{4}-\d{2}-\d{2}T[\d-]+)', 1) AS run_ts
FROM read_json_auto('apps/scraper/data/2*.json', filename = true, union_by_name = true);
```

Para o Postgres, sempre parta de:

```sql
CREATE TEMP VIEW real_listings AS
SELECT * FROM listings WHERE portal <> 'Seed' AND external_id NOT LIKE 'WM-%';
```

### Passo 1: validação de contrato (schema conformance)

Objetivo: garantir que tipo e formato de cada campo batem com o contrato da seção 1.3 antes de olhar valores.

- Conte nulos e vazios por campo (o scraper envia `""` em vez de omitir).
- Valide os formatos: `seenAt`/`publishedAt` em ISO 8601 com `Z`, `price` numérico, `externalId` com `^\d+$` (Webmotors).
- No stream, verifique mensagens sem `externalId`/`portal` (o lixo de teste atual). Elas devem ser descartadas e logadas, não persistidas.

```sql
SELECT
  count(*)                                         AS n,
  count(*) FILTER (WHERE publishedAt IS NULL)      AS sem_published,
  count(*) FILTER (WHERE city = '')                AS sem_city,
  count(*) FILTER (WHERE odometer = 0)             AS km_zero,
  count(*) FILTER (WHERE NOT regexp_matches(externalId, '^\d+$')) AS id_invalido,
  count(*) FILTER (WHERE length(location) <> 2)    AS uf_invalida
FROM raw;
```

**Critério de saída:** taxa de `publishedAt` nulo < 5%. Acima disso, P3 está distorcendo `avgDaysOnMarket`.

### Passo 2: profiling estatístico

Por campo numérico (`price`, `odometer`, `yearModel`, `fipePercent`): min, p1, p5, p50, p95, p99, max, desvio padrão. Por campo categórico (`brand`, `model`, `city`, `state`, `sellerAdType`): cardinalidade e top-N.

```sql
SELECT brand, model,
       count(*) n,
       quantile_cont(price, [0.01, 0.5, 0.99]) p_price,
       quantile_cont(odometer, [0.01, 0.5, 0.99]) p_km
FROM raw GROUP BY ALL ORDER BY n DESC;
```

O que procurar:
- `price` em valores redondos suspeitos (`1`, `1000`, `999999`), que são placeholders.
- `odometer = 0` com `yearModel` antigo: km não informado, não zero km. Trate como `null`.
- `fipePercent` fora de [30, 200], que indica preço errado ou versão errada.
- `city` com variações de grafia (`Sao Paulo`, `SÃO PAULO`, `São Paulo `).

### Passo 3: padronização de tipos e formatos

| Campo | Regra |
|---|---|
| `location` | Siglas com 2 letras maiúsculas, **validadas contra a lista das 27 UFs** (mesma lista de `BRAZILIAN_STATES`). Fora do domínio, rejeite e logue. Não use o fallback das 2 primeiras letras (P7). |
| `city` | `trim` → colapsar espaços → Unicode NFC → title case pt-BR (`de/da/do/dos` em minúsculo). `""` vira `NULL`. Opcional: validar contra a tabela de municípios do IBGE por UF. |
| `publishedAt` | Parse com timezone explícito. Se a string não tem offset, assuma `America/Sao_Paulo` e converta para UTC (P4). |
| `price` | `NUMERIC(12,2)`. `<= 0` deve ser rejeitado (o `CHECK` aceita 0). |
| `mileage` | `0` com `vehicle_year < ano_atual - 1` vira `NULL`. |
| `vehicle_year` | Domínio `[1950, ano_atual + 1]` (o `CHECK` da migration só exige `>= 1900`). |
| `store` | `trim`, `""` vira `NULL`. |

### Passo 4: entity resolution do modelo (normalização)

Esse é o campo que define a chave do ranking. Técnicas, em ordem:

1. **Mede a cobertura.** Rode o normalizer sobre `brand + ' ' + model` de `raw` e calcule `% NAO_CLASSIFICADO`. A meta é < 2% dos anúncios dentro dos preços filtrados.
2. **Top-N dos não classificados.** Agrupe pelo texto bruto, ordene por volume e decida caso a caso entre (a) adicionar ao catálogo (via migration nova) ou (b) adicionar um alias.
3. **Corrija o P1.** Tokens numéricos só devem ser removidos quando **não** são o próprio nome do modelo. Duas abordagens:
   - fazer o match exato **antes** da limpeza de números (o Webmotors já entrega `Make` e `Model` separados e limpos, então `"PEUGEOT" + "208"` bate direto com o catálogo);
   - ou remover apenas números com 4 dígitos entre 1950 e 2035 (anos) e cilindradas (`1.0`, `2.0`), preservando `208`, `2008`, `3008` e `03`.
4. **Teste de regressão por modelo.** Para cada linha de `vehicle_models`, `normalize(brand + ' ' + model)` precisa devolver exatamente `brand || ' ' || model`. Esse teste falha hoje para os Peugeot. Adicione-o ao `VehicleNormalizerTest`.
5. **Matriz de confusão do fuzzy.** Para matches fuzzy (score entre 0.80 e 1.0), amostre 50 e revise à mão. Pares de risco: `ONIX`/`ONIX PLUS`, `HB20`/`HB20S`, `COROLLA`/`COROLLA CROSS`, `PAJERO`/`PAJERO SPORT`. Se houver confusão, suba o threshold ou exija match exato da marca.
6. **Rastreabilidade.** Logue (ou persista, via nova migration) o texto bruto e o score junto com `normalized_model`. Sem isso a etapa 2 não é repetível com dados de produção.

### Passo 5: identidade e deduplicação

Três níveis:

1. **Dentro da rodada:** já existe (`seenIds` por `UniqueId`). Valide com `SELECT externalId, count(*) FROM raw GROUP BY run_ts, externalId HAVING count(*) > 1`.
2. **Entre rodadas (mesmo ID):** o upsert por `(portal, external_id)` já resolve. Valide que nenhuma linha muda de `normalized_model` entre rodadas (isso indica instabilidade do normalizer).
3. **Relist com ID novo (P6):** monte uma *fingerprint* do veículo físico:

   ```text
   fp = hash(store, brand, model, version, yearFabrication, yearModel, color, bucket(odometer, 500 km))
   ```

   Um par (SOLD em t, ACTIVE novo com a mesma `fp` aparecendo em t ± 3 dias) é um **relist**, não uma venda. Nesse caso:
   - a "venda" não entra em `sold_last_*` nem em `average_days_on_lot_*`;
   - o pátio do veículo continua a partir do `first_seen_at` original.

   Antes de implementar, quantifique o problema: `% das vendas que têm fingerprint reaparecendo em ≤ 3 dias`. Acima de 5%, a regra é necessária. `version` e `color` só existem no JSON hoje, então a implementação exige levá-los ao stream (e a uma nova migration).

### Passo 6: consistência temporal

Invariantes por anúncio, para checar via SQL e aplicar na ingestão:

| Invariante | Ação quando violada |
|---|---|
| `first_seen_at <= last_seen_at` (é `CHECK` no banco) | Se `publishedAt > seenAt`, use `seenAt`. Hoje isso daria erro de constraint e deixaria a mensagem presa no PEL. |
| `publishedAt` não pode ser absurdo (> 365 d antes do `seenAt`) | Trate como republicação ou data inválida e caia para `seenAt`. Marque a linha. |
| `last_seen_at` só avança | Use `GREATEST(last_seen_at, :seenAt)` em `updateFrom` (P9: mensagens fora de ordem). |
| `first_seen_at` só recua | Se chegar um `publishedAt` válido depois de uma ingestão que caiu no fallback, `first_seen_at = LEAST(first_seen_at, publishedAt)` (P3). |
| `sold_at >= first_seen_at` | Hoje é descartado silenciosamente no cálculo. Conte as ocorrências: são bug de dado, não ruído. |

Corrija também a origem do P3: no `detail-api.ts`, erros de rede **não** devem ir para o cache como `null`. Só um `CreatedDate` ausente de verdade deve ser cacheado.

Para medir o impacto do fallback:

```sql
SELECT (first_seen_at = (SELECT min(last_seen_at) FROM real_listings)) AS caiu_no_fallback_dia1,
       count(*)
FROM real_listings GROUP BY 1;
```

Anúncios já no ar no primeiro dia de coleta e sem `publishedAt` sofrem **censura à esquerda**: o pátio aparece menor do que é. Exclua-os do cálculo de dias até ter `publishedAt` ou até passarem 60 dias de operação.

### Passo 7: inferência do evento de venda

`SOLD` hoje significa que o anúncio saiu do ar, e isso **não** equivale a venda. Técnicas:

1. **Confirmação em duas leituras.** Só marque SOLD depois de 2 checks consecutivos com 404 ou redirect, separados por ≥ 6 h. Isso elimina falsos positivos de instabilidade do portal.
2. **`sold_at` = ponto médio** entre o último 200 (`last_seen_at`) e o primeiro 404. Hoje é o horário do check, o que gera um viés para cima igual a metade do intervalo do checker.
3. **Filtro de relist** (passo 5) antes de contar a venda.
4. **Gate de completude da rodada.** O `ListingRemovalDetectionJob` (auto-SOLD por ausência, hoje desligado) só deve rodar se a rodada do scraper coletou ≥ 95% de `response.Count` e não bateu `maxItems`. Rodada parcial (páginas puladas, rate limit) não é evidência de ausência (P11).
5. **Taxa de saída diária por UF** como métrica de sanidade. Um salto de mais de 3σ em relação à média móvel de 14 d indica problema de coleta, não mercado aquecido. Nesses dias, o `GiroEngineJob` deve pular a rodada.

### Passo 8: outliers

Aplique **por grupo** `(normalized_model, location)`, nunca no global, porque um Hilux de R$ 300 mil não é outlier e um Kwid de R$ 300 mil é.

- **Preço:** IQR por grupo, removendo valores fora de `[Q1 − 1.5·IQR, Q3 + 1.5·IQR]`. Com n < 8, use MAD: `|x − mediana| / (1.4826·MAD) > 3.5`. Como sinal adicional, `fipePercent < 40` ou `> 180`.
- **Dias de pátio:** não corte pela cauda superior (carro encalhado é sinal real). Corte apenas `< 0.25 d` (menos de 6 h), que quase sempre é relist ou erro.
- **Km:** `mileage / max(1, ano_atual − vehicle_year) > 80 000 km/ano` é suspeito.

Outliers saem do **cálculo** (`avg_price`, médias), mas continuam em `listings`: o detalhe mostra o anúncio real.

### Passo 9: agregação robusta (`model_market_metrics`)

Regras para o `GiroEngineJob`, respeitando as colunas existentes:

1. Exclua `normalized_model = 'NAO_CLASSIFICADO'` da agregação (P2).
2. **Amostra mínima:** com `sold < 3` na janela, grave `average_days_on_lot_* = NULL` e `ranking_score_* = 0`. A coluna já aceita `NULL` e a UI já trata `null` como "sem vendas" (P12). Outra opção é suavizar com média bayesiana em direção à média da UF:
   ```text
   avg_suavizada = (n·média_modelo + k·média_UF) / (n + k),  k = 3
   ```
3. **Média vs. mediana:** dias de pátio têm cauda longa. A coluna se chama `average_*` e a UI exibe "média", então mantenha a média, mas compare com a mediana na análise. Se divergirem mais de 30% em muitos modelos, leve a discussão ao produto antes de trocar.
4. **`avg_price`:** decida e documente uma definição única. Recomendação: **só ativos**, depois do filtro de outliers. Isso alinha com o detalhe (P10) e representa o preço de mercado atual.
5. **Arredondamento:** `NUMERIC(10,2)` para dias e `(12,4)` para score. Arredonde só na escrita (já é assim).

### Passo 10: testes de qualidade (data contracts)

Rode depois de cada execução do `GiroEngineJob` (como teste de integração ou como query de monitoramento). Todas devem retornar 0 linhas:

```sql
-- 1. modelo fora do catálogo no read model
SELECT m.normalized_model FROM model_market_metrics m
LEFT JOIN vehicle_models v ON v.normalized = m.normalized_model WHERE v.id IS NULL;

-- 2. UF fora do domínio
SELECT DISTINCT location FROM listings
WHERE location NOT IN ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA',
                       'PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO');

-- 3. janela 7d maior que a de 30d
SELECT * FROM model_market_metrics WHERE sold_last_7_days > sold_last_30_days;

-- 4. média sem venda ou venda sem média
SELECT * FROM model_market_metrics
WHERE (sold_last_30_days = 0) <> (average_days_on_lot_30d IS NULL);

-- 5. cidade com variações de grafia (deve ser vazio após o passo 3)
SELECT lower(unaccent(trim(city))) k, array_agg(DISTINCT city) FROM listings
GROUP BY 1 HAVING count(DISTINCT city) > 1;   -- requer extensão unaccent

-- 6. read model atrasado (o job roda a cada 30 min)
SELECT max(updated_at) FROM model_market_metrics HAVING max(updated_at) < now() - interval '1 hour';

-- 7. SOLD com pátio negativo ou < 6 h (relist ou erro)
SELECT count(*) FROM listings WHERE status = 'SOLD' AND sold_at - first_seen_at < interval '6 hours';
```

Métricas para monitorar por rodada: `% NAO_CLASSIFICADO`, `% publishedAt nulo`, `coletados / response.Count`, mensagens descartadas (IAE), tamanho do PEL (`XPENDING girorapido:events worker-group`).

---

## 4. Checklist de execução

- [ ] Limpar o stream de teste (`XTRIM girorapido:events MAXLEN 0` em dev) e rodar o scraper em ≥ 3 dias diferentes.
- [ ] Passos 0 a 2 sobre `data/*.json` e relatório de profiling.
- [ ] Passo 4: medir `% NAO_CLASSIFICADO`, corrigir P1 e adicionar o teste de regressão do catálogo.
- [ ] Passo 9.1: filtrar `NAO_CLASSIFICADO` no `GiroEngineJob`.
- [ ] Passos 3 e 6: padronização e invariantes temporais na ingestão (`ListingsIngestionJob` / `DealerListing`).
- [ ] Passo 5: quantificar relist. Se > 5%, propor a migration para `version`, `color` e a fingerprint.
- [ ] Passo 7: confirmação em 2 leituras e `sold_at` no ponto médio, no checker.
- [ ] Passos 8 e 9: outliers por grupo e amostra mínima.
- [ ] Passo 10: queries de contrato no CI ou em monitoramento.
- [ ] P9: XAUTOCLAIM no PEL com limite de tentativas e dead-letter stream.

Qualquer item que exija coluna nova (texto bruto do modelo, `version`, `color`, fingerprint, histórico de preço) **precisa de migration `V2+` no backend**. Descreva a proposta antes de implementar (regra do `CLAUDE.md`).
