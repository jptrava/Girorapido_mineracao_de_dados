# 📊 Handoff — Dev Dados: escopo de trabalho no `apps/worker`

> Este documento mapeia o que já está pronto no Worker e o que é responsabilidade do Dev Dados a partir daqui. Objetivo: o Dev Dados trabalhar dentro de `apps/worker/src/main/java/com/girorapido/worker/processing/` sem precisar entender o resto do serviço em profundidade.

---

## ✅ O que já está pronto (não mexer, só consumir)

- Consumo do Redis Stream funcional (`ListingsIngestionJob` lê, faz upsert básico e dá `XACK`).
- Schema do banco migrado (`listings` e `model_market_metrics`), com constraints e índices.
- Entidades JPA criadas: `DealerListing`, `ModelMarketMetric` (+ `ModelMarketMetricId`).
- Repositories básicos (`DealerListingRepository`, `ModelMarketMetricRepository`).
- Enum `ListingStatus` (`ACTIVE`, `SOLD`).
- `ListingRemovalDetectionJob` (marca `SOLD`/`is_ghost`) e `GiroEngineJob` (esqueleto do cron de 30min) já agendados — a lógica de cálculo dentro deles é o que falta (ver abaixo).

## 🎯 O que é escopo do Dev Dados

Todo o trabalho abaixo vive (ou deveria viver) dentro de:
```
apps/worker/src/main/java/com/girorapido/worker/processing/
├── normalization/     # fuzzy match, catálogo de modelos
├── metrics/           # cálculo de Time-to-Sell e RankingScore
└── fleet/             # provider de dados de frota (se aplicável)
```

### 1. Normalização de Modelo (`processing/normalization/`)

**Problema a resolver:** o campo bruto que chega no payload (ex: `"gol 1.0 4p flex"`, `"VW Gol G6 Flex"`, `"Volkswagen Gol Trend"`) precisa virar um valor único e consistente pra alimentar `normalized_model` — hoje esse campo está recebendo o texto bruto como placeholder.

**O que fazer:**
- Implementar `VehicleNormalizer` (ou nome equivalente) com fuzzy matching (Levenshtein, Jaro-Winkler, ou biblioteca pronta) contra um catálogo de modelos conhecidos (FIPE é a fonte mais confiável de referência).
- Definir onde/como esse catálogo vive: tabela própria no Postgres (`vehicle_models` ou similar — precisa de nova migration Flyway), arquivo estático versionado no repo, ou API externa da FIPE. **Decisão em aberto, alinhar com o Dev 02 antes de escolher**, pois impacta schema.
- Expor um método simples, ex: `String normalize(String rawModel)`, que o `ListingsIngestionJob` já está pronto pra chamar no lugar do placeholder atual.
- Definir o comportamento pra casos sem match confiável (threshold de confiança): descartar o anúncio, salvar como "não classificado", ou salvar o texto bruto mesmo. **Decisão de negócio, não só técnica** — vale validar com quem entende o produto.

### 2. Cálculo de Métricas (`processing/metrics/`)

**Time-to-Sell:**
- Implementar `TimeToSellCalculator`, usado dentro do `GiroEngineJob`.
- Entrada: listings com `status = SOLD` de um `(normalized_model, location)`.
- Cálculo: média de `sold_at - first_seen_at` (em dias) para esse grupo.
- Cuidado com outliers: um listing com `is_ghost = true` que "vendeu" depois de 200 dias parado provavelmente não deveria entrar na média de tempo de pátio real — decidir se `is_ghost` é filtrado antes do cálculo (recomendado).

**Volume de Giro (7 e 30 dias):**
- Contar `SOLD` com `sold_at` dentro da janela, agrupado por `(normalized_model, location)`.

**RankingScore:**
- Fórmula que combina os dois acima, com **peso maior pro giro de 7 dias** (conforme especificado no resumo de produto).
- Sugestão de ponto de partida (a validar/ajustar com dados reais):
  `score = (peso_7d * sold_last_7_days + peso_30d * sold_last_30_days) / (average_days_on_lot + constante_suavização)`
- A constante de suavização evita divisão por zero ou scores absurdos quando `average_days_on_lot` é muito baixo (poucos dados). Testar com dados reais antes de fixar os pesos.
- **Esse é o ponto onde mais vale iteração** — não precisa acertar de primeira, é esperado ajustar a fórmula depois de ver a Tier List real com dados de mercado.

### 3. Expansão do schema `model_market_metrics` (nova demanda — dashboard)

A tela principal do dashboard (Ranking de Giro por Modelo) precisa de campos e de um modelo de agregação que a tabela atual não cobre. Isso é uma **nova migration Flyway** no schema do Worker, e a lógica de preenchimento desses campos entra no `GiroEngineJob`/`processing/metrics/` junto com o que já foi mapeado na seção 2.

**Campos que faltam:**
- `brand` e `model` separados (hoje existe só `normalized_model` único, ex: "Chevrolet Onix" junto). Avaliar com o Dev 02 se isso significa dividir o campo existente ou adicionar dois novos.
- `sample_size` — quantidade de anúncios finalizados (SOLD) que entraram na média do período.
- `avg_price` — preço médio dos anúncios daquele modelo no período.
- Suporte a **período selecionável**, ao invés de só janelas fixas de 7/30 dias: a tela permite escolher "Atual (30 dias)", "Esta semana", "Este mês", "Mês passado". Isso muda a agregação de "uma linha por modelo/região sempre atualizada" para "uma linha por modelo/região/período", recalculada e mantendo histórico dos períodos fechados (não só o mais recente).
- Sinalização de amostra pequena: a tela precisa indicar quando `sample_size < 3` (ex: "amostra pequena"), então esse threshold deve ficar em algum lugar acessível (constante ou campo calculado).

**Decisões em aberto (alinhar com Dev 02 antes de migrar):**
1. Divide `normalized_model` em `brand` + `model`, ou mantém como está e adiciona os dois novos campos por cima?
2. Como fica o cálculo de "variação vs. período anterior" — é um campo persistido na tabela, ou calculado on-the-fly pela API comparando duas linhas (período atual vs. anterior)? Recomendo calculado na API (menos duplicação, mais simples de manter), mas confirmar.
3. Estratégia de armazenamento de períodos históricos (uma linha por período fechado) muda o `DELETE+INSERT` que tínhamos combinado antes — precisa virar um INSERT append-only por período, sem apagar o histórico. Rever isso ao implementar.

### 4. Contrato de dados (payload do Scraper)

- Hoje existe um DTO provisório (`RawListingPayload`) com um chute dos campos mínimos: `externalId`, `portal`, `model` (bruto), `price`, `location`, `seenAt`.
- **Ação necessária:** validar com quem está no Scraper (Node/TS) se esse é de fato o formato real que vem do OLX/Webmotors, ou se precisa de campos adicionais (ex: ano do veículo, quilometragem — que podem ajudar a normalização a ser mais precisa).
- Qualquer mudança nesse contrato deve ser avisada ao Dev 02, já que `ListingsIngestionJob` depende dele.

---

## 🧪 O que testar

- Testes unitários de `VehicleNormalizer`: casos reais de variações de texto (abreviações, erros de digitação, ordem de palavras diferente) → mesmo resultado normalizado.
- Testes unitários de `TimeToSellCalculator` e do cálculo de `RankingScore`: cenários com números conhecidos, conferindo a matemática manualmente.
- **Não precisa** escrever testes de integração com Redis/Postgres — isso já está coberto pelo Dev 02 no nível do Job. O foco aqui é lógica pura, testável sem banco/fila.

## 🚫 O que NÃO é escopo deste trabalho

- Configuração de Redis, Postgres, Flyway, Docker — já pronto.
- Estrutura dos Jobs agendados (`@Scheduled`) — já pronto, só chamam os métodos que faltam implementar.
- Backend API (`apps/backend`) — fora do escopo do Worker, é outro serviço.

## 📬 Dúvidas / decisões que precisam de alinhamento antes de começar

1. Onde vive o catálogo de modelos de referência pra normalização (tabela nova, arquivo estático, API FIPE)?
2. Qual o critério de corte quando o fuzzy match não tem confiança suficiente?
3. Quais campos exatos o Scraper realmente envia (validar contrato real vs. o DTO provisório)?
4. Pesos iniciais da fórmula de `RankingScore` — quem valida se o resultado "faz sentido" pro negócio?
5. `brand`/`model` separados ou campos novos além do `normalized_model` existente?
6. `variação vs. período anterior` calculada na API ou persistida na tabela?
7. Confirmar a mudança de estratégia de escrita (append-on ly por período em vez de recalcular a linha mais recente)