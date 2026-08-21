# Technical Specification: GiroRápido MVP - Inteligência de Liquidez Automotiva (SaaS B2B)

## Problem Statement

Lojistas e gestores de revendas de veículos seminovos no Brasil enfrentam alto custo de oportunidade e perda de margem devido ao tempo elevado de pátio ("carros encalhados"). Atualmente, as decisões de compra de estoque são tomadas de forma reativa ou baseadas em intuição, sem visibilidade em tempo real da velocidade real de saída (Time-to-Sell) e da densidade de concorrência na microrregião de atuação da loja.

## Solution

O **GiroRápido** é uma plataforma B2B SaaS de inteligência de mercado automotivo que fornece uma **Buy List Pró-Ativa (Ranking de Giro)** para lojistas de seminovos. O sistema indica exatamente quais modelos de veículos possuem a maior saída (menor tempo de pátio em dias) e menor concorrência na região do lojista (escopo inicial: DDD 11 e faixa de preço configurável até R$ 120.000).

A solução opera através de uma arquitetura baseada em eventos (Event-Driven Ingestion):
1. **Coleta Automática**: Workflows no **n8n** com **Proxies Residenciais Rotativos** capturam diariamente anúncios nos portais OLX e Webmotors.
2. **Buffer Assíncrono**: Endpoints REST em **.NET 9** gravam o payload bruto instantaneamente em uma fila **Redis Stream**.
3. **Higienização & Inteligência**: Um **.NET BackgroundWorker** processa os dados com fuzzy matching (`VehicleNormalizerService`), agrupa re-publicações de anúncios em uma janela de 7 dias e descarta anúncios "fantasmas" (>60 dias sem alteração).
4. **Cálculo do Score de Giro**: Cruza dados de oferta raspada com dados oficiais de transferências (SENATRAN) e referência de preço (Tabela FIPE).
5. **Dashboard React**: Apresenta KPIs e o Ranking de Giro ao lojista via assinatura mensal B2B (R$ 299 a R$ 599/mês).

## User Stories

1. As a car dealership manager, I want to receive a proactive Buy List for my region (DDD 11), so that I know exactly which vehicle models to buy from auctions and trade-ins for fast turnover.
2. As a dealership manager, I want to filter the Buy List by a maximum vehicle price (up to R$ 120.000), so that the recommendations match my store's operating capital.
3. As a dealership manager, I want to see the average Time-to-Sell (dias em pátio) and competitor stock density for specific car models, so that I can price trade-in offers accurately.
4. As a system administrator, I want the n8n scraping workflows to be configurable via environment variables (`MAX_PRICE`, `DDD`), so that the target market scope can be expanded without code deployment.
5. As a system backend, I want incoming webhooks from n8n to be pushed immediately into a Redis Stream queue (<5ms response time), so that the system handles scraping traffic spikes cleanly.
6. As a .NET Background Worker, I want to normalize raw vehicle model strings using fuzzy matching (`VehicleNormalizerService`), so that different listing titles (e.g. "VW POLO 1.0" vs "VOLKSWAGEN POLO MPI") map to the same FIPE benchmark.
7. As a .NET Background Worker, I want to group ad reposts created within 7 days of deletion, so that seller relistings do not distort the true Time-to-Sell calculation.
8. As a .NET Background Worker, I want to flag and exclude listings active for more than 60 days without updates (`IS_GHOST = true`), so that forgotten ads do not inflate median turn time.
9. As a frontend React user, I want a clean dark/light UI dashboard with regional KPI cards, turnover score rankings, and sales trend charts, so that I can make quick inventory decisions.

## Implementation Decisions

### 1. Ingestão & Parametrização (n8n + API .NET)
- **Filtros de Raspagem**: O workflow n8n utiliza parâmetros de busca HTTP baseados em variáveis de ambiente (`SCRAPE_DDD=11`, `SCRAPE_PRICE_MAX=120000`).
- **Endpoint de Ingestão**: `POST /api/v1/ingest/listings` recebe o JSON do n8n e enfileira na stream `listings:incoming` do Redis 7.

### 2. Higienização & Regras de Negócio (.NET 9 Worker)
- **Fuzzy Matching (`VehicleNormalizerService`)**: Remove pontuações, padroniza marcas/modelos e faz match com a Tabela FIPE (API Parallelum).
- **Detecção de Tempo de Pátio (Time-to-Sell)**:
  - Marca a primeira aparição ($T_{start}$).
  - Quando o anúncio retorna `404 Not Found` por 3 checagens seguidas, define $T_{end}$ e marca `Status = Sold`.
  - Tempo em pátio = $T_{end} - T_{start}$ em dias.
- **Janela de Relisting (7 dias)**: Se um veículo com as mesmas características (modelo, ano, KM aproximado, localidade) for removido e recriado em $\le 7$ dias, os períodos são unificados.
- **Filtro de Anúncios Fantasmas**: Anúncios ativos sem alteração há $>60$ dias recebem `IsGhost = true` e são ignorados no cálculo da mediana do Score de Giro.

### 3. Persistência (PostgreSQL 16 + MongoDB)
- **PostgreSQL 16**: Armazena entidades de domínio (`Listings`, `NormalizedVehicles`, `TurnoverMetrics`, `FipeReferences`).
- **MongoDB / JSONB Staging**: Retém os JSONs brutos extraídos do OLX/Webmotors para auditoria e log.

### 4. API & Dashboard REST (.NET 9 + React 19)
- Endpoint `GET /api/v1/turnover/buylist?ddd=11&maxPrice=120000` retorna o ranking filtrado dinamicamente para o frontend React.

## Testing Decisions

- **Test Seam (Domain & Application)**: Testes unitários focados nas regras de negócio principais em `GiroRapido.UnitTests`.
- **Módulos Testados**:
  1. `VehicleNormalizerServiceTests`: Validação da higienização de strings por fuzzy match.
  2. `RelistingDetectionTests`: Validação do reagrupamento de anúncios deletados e recriados em $\le 7$ dias.
  3. `GhostListingFilterTests`: Garantia de que anúncios $>60$ dias não afetam a mediana de tempo de pátio.
  4. `GiroScoreEngineTests`: Validação da fórmula de liquidez ($\text{Mediana Pátio} \times \frac{\text{Demanda SENATRAN}}{\text{Oferta Ativa}}$).
- **Prior Art**: Testes xUnit / FluentAssertions existentes na solução `GiroRapido.sln`.

## Out of Scope

- Garimpo direto de veículos C2C para compra direta pelo lojista (backlog em `Planos_dados_soltos/FUTURE_FEATURES.md`).
- Cobertura nacional fora de SP (DDD 11/12) no lançamento inicial do MVP.

## Further Notes

- Documento criado em conformidade com as regras de workflow do repositório em [AGENTS.md](file:///C:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/AGENTS.md) e a especificação de domínio em [docs/agents/domain.md](file:///C:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/docs/agents/domain.md).
