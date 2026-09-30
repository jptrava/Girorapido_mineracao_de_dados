# Débitos Técnicos — Ranking de Giro

> **Origem:** code review das tasks TASK-01 (ranking por janela 7d/30d) e TASK-02 (filtros de mercado), 30/09/2026.
> **Status:** em aberto. Os demais achados do review foram corrigidos no mesmo PR.

Este documento registra dois problemas que **não foram corrigidos** no PR por fugirem do escopo das tasks ou dependerem de decisão de produto. Cada seção traz o contexto, o risco concreto e a ação recomendada.

| # | Débito | Serviço | Severidade | Esforço |
|---|--------|---------|------------|---------|
| D1 | Cálculo de tempo de pátio duplicado fora da camada `processing` | `apps/worker` | Média (manutenção) | ~0,5 dia |
| D2 | Frontend mostra valores que não vêm da API (preço e marcas) | `apps/frontend` | Média (confiança do dado) | ~0,5 dia + decisão de produto |

---

## D1 — Cálculo de tempo de pátio duplicado fora da camada `processing`

### Contexto

A arquitetura do projeto define que **a lógica de processamento vive em `processing/`** e é consumida pelos jobs e consumers (ver [ARQUITETURA_E_REPOSITORIO.md](ARQUITETURA_E_REPOSITORIO.md) e `.claude/CLAUDE.md`: *"The Data Processing service contains the core processing logic used by consumers"*).

Hoje o cálculo do tempo de pátio existe em **dois lugares**:

| Local | O que faz | Usado? |
|-------|-----------|--------|
| `worker/.../processing/metrics/TimeToSellCalculator.java` | Média de dias de pátio de uma lista, com filtros de qualidade (ghost, `soldAt` nulo, `firstSeenAt` nulo, duração negativa) e flag `isLowSample` (< 3 amostras) | **Não** — nenhum código de produção chama |
| `worker/.../job/GiroEngineJob.java` (`aggregate`) + `job/MetricAccumulator.java` | Os mesmos filtros de qualidade, mais a divisão em janelas de 7d/30d e a fórmula do ranking score | **Sim** — é o que alimenta `model_market_metrics` |

A regra de negócio mais importante do produto (o giro) ficou no pacote `job`, que deveria só orquestrar: buscar dados, chamar o processamento e persistir.

### Risco

- **Divergência silenciosa:** quem ajustar o critério de qualidade (por exemplo, descartar outliers acima de 180 dias) no `TimeToSellCalculator` — o lugar "óbvio" pelo nome — não altera nada em produção.
- **Recurso perdido:** o `isLowSample` já existe e não chega ao dashboard. Um modelo com 1 venda na janela aparece no ranking com a mesma confiança de um com 80.
- **Testabilidade acoplada:** a regra do score só é testável via `GiroEngineJob.aggregate` (package-private) ou pelo teste de integração com Postgres.

### Ação recomendada

1. **Mover a regra para `processing/metrics`:**
   - `MetricAccumulator` → `processing/metrics/MarketMetricAccumulator` (público, sem dependência de Spring).
   - Extrair o filtro de qualidade de uma venda para um único método, por exemplo `TimeToSellCalculator.daysOnLot(DealerListing): OptionalDouble`, usado tanto pelo cálculo em lista quanto pela agregação por janela.
   - Mover a fórmula do score (`vendas / (média + 5)`) para `processing/metrics` como constante e método documentados.
2. **Deixar o `GiroEngineJob` só como orquestrador:** `findForMetrics` → `MarketMetricsAggregator.aggregate(listings, now)` → `upsert` → limpeza das linhas órfãs.
3. **Remover a duplicação:** apagar o laço de `TimeToSellCalculator.calculate` ou reescrevê-lo sobre o método extraído. Manter `TimeToSellResult` se o `isLowSample` for exposto.
4. **(Opcional, depende de produto)** Persistir `low_sample_7d/30d` ou expor `salesVolume < 3` como "amostra baixa" no frontend.
5. **Testes:** migrar `GiroEngineAggregationTest` para o pacote `processing.metrics`. Manter `JobsIntegrationTest` como teste de ponta a ponta.

**Critério de pronto:** existe um único ponto no código que decide se uma venda entra no cálculo e quantos dias de pátio ela teve; `job/` não contém regra de negócio.

---

## D2 — Frontend mostra valores que não vêm da API

### Contexto

O frontend deve ser **apenas apresentação** (`.claude/CLAUDE.md`: *"The Frontend is responsible only for presentation and interaction"*). Na TASK-01 foram removidos o ranking de demonstração (`mockData.ts`) e o volume inventado (`getSampleSize`). Dois pontos parecidos continuam:

**D2.a — Preço inventado (`apps/frontend/src/utils/matrixUtils.ts`, `getPrice`)**

```ts
if (item.avgPrice != null && item.avgPrice > 0) return item.avgPrice;
if (REFERENCE_PRICES[key]) return REFERENCE_PRICES[key];   // tabela fixa no código
... match parcial por nome ...
return 85000;                                               // valor arbitrário
```

Esse preço é usado na **coluna "Preço Médio" da tabela** (`RankingTable.tsx`) e no **eixo Y da Matriz de Oportunidades** (`OpportunityMatrix.tsx`).

**D2.b — Marcas fixas (`apps/frontend/src/services/api.ts`, `getBrands`)**

Se `GET /ranking/brands` falhar ou devolver lista vazia, o dropdown recebe `COMMON_BRANDS` (lista fixa em `types/index.ts`).

### Risco

- **D2.a:** hoje o backend sempre envia `avgPrice`, porque toda métrica nasce de anúncios com preço (`price NOT NULL`). Então o fallback está dormente. Mas qualquer mudança futura que produza `avgPrice = null` faz o lojista ver **"R$ 85.000"** como preço de mercado, sem nenhum aviso. É exatamente o tipo de número inventado que a TASK-01 proibiu. A tabela `REFERENCE_PRICES` também envelhece: são preços fixos de 2026.
- **D2.b:** em uma UF sem dados, ou com a API fora, o dropdown oferece marcas que não têm dado nenhum. Todo filtro escolhido resulta em "Nenhum veículo encontrado", e o erro real fica escondido.

### Ação recomendada

**D2.a — Preço**
1. Trocar o retorno de `getPrice` para `number | null` (ou usar `item.avgPrice` direto) e **apagar `REFERENCE_PRICES`**.
2. **Tabela:** exibir `—` quando o preço for nulo, como já se faz com o tempo de pátio.
3. **Matriz:** excluir do gráfico os itens sem preço, como já se faz com os itens sem tempo de pátio (o eixo Y precisa de valor real), e mostrar no rodapé "N modelos sem preço fora do gráfico".
4. **Teste:** item com `avgPrice: null` exibe `—` na tabela e não aparece na matriz.

**D2.b — Marcas**
1. `getBrands` passa a retornar o que a API devolveu. Em caso de erro, propaga a falha, sem fallback.
2. **Dashboard:** lista vazia desabilita o seletor com "Sem marcas com dados" (mesmo padrão do seletor de cidade). Erro de rede mostra aviso discreto e mantém o seletor desabilitado.
3. **Apagar `COMMON_BRANDS`**, se não sobrar uso.

**Decisão de produto necessária:** confirmar que a regra vale para toda a UI: *"sem dado real → mostrar ausência (`—`, desabilitado, fora do gráfico); nunca estimar"*. Se o produto quiser estimativas (ex.: preço FIPE como referência), elas devem vir do **backend**, com origem explícita na resposta (`priceSource: "MARKET" | "FIPE"`) e rótulo visível na UI. Não devem vir de tabela fixa no frontend.

**Critério de pronto:** `grep -rn "REFERENCE_PRICES\|COMMON_BRANDS" apps/frontend/src` não retorna nada, e todo valor numérico exibido no dashboard vem de um campo da API ou aparece como ausente.
