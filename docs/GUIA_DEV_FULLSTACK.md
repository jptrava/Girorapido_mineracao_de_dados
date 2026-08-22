# ⚙️ Guia de Onboarding & Tarefas: Desenvolvedor Full Stack / Arquitetura

Bem-vindo ao time do **GiroRápido**!
Seu foco principal no projeto é a **arquitetura do sistema**, **integração ponta a ponta (Backend, Worker, Redis, Postgres e Frontend)** e a **preparação da infraestrutura para deploy em produção**.

---

## 🏗️ 1. Visão Geral da Arquitetura

O sistema é construído sobre os princípios de **Clean Architecture** em C# .NET 9 e uma ingestão desacoplada orientada a eventos:

```mermaid
flowchart TD
    subgraph Ingestao["1. Ingestão & Buffer"]
        SCRAPER["Scrapers / n8n"] -->|POST /api/v1/ingest/listings| API["GiroRapido.Api (.NET 9)"]
        API -->|Enqueue < 5ms| REDIS[("Redis Stream")]
    end

    subgraph Processamento["2. Processamento & Normalização"]
        REDIS -->|Consume| WORKER[".NET BackgroundWorker"]
        WORKER --> NORMALIZER["VehicleNormalizerService"]
        WORKER --> DETECTOR["Detector de Remoção/Venda"]
        WORKER -->|Persistência| PG[("PostgreSQL 16")]
    end

    subgraph Aplicacao["3. Métricas & Interface"]
        ENGINE["GiroEngineWorker (Background)"] -->|Calcula & Grava| PG
        PG --> MEDIATOR["Mediator (Queries / Giro Engine)"]
        MEDIATOR --> API_REST["Web API REST"]
        API_REST --> UI["Frontend React / Vite"]
    end
```

### Arquivos-Chave do Projeto para Estudo:
1. **Infraestrutura e Banco:**
   * Docker Compose de Desenvolvimento: [`docker-compose.yml`](../docker-compose.yml)
   * Docker Compose de Produção: [`docker-compose.prod.yml`](../docker-compose.prod.yml)
   * Injeção de Dependências (Infra): [`GiroRapido.Infrastructure/DependencyInjection.cs`](../GiroRapido/GiroRapido.Infrastructure/DependencyInjection.cs)
   * DbContext e Mapeamentos: [`GiroRapido.Infrastructure/Persistence/GiroDbContext.cs`](../GiroRapido/GiroRapido.Infrastructure/Persistence/GiroDbContext.cs)
2. **API & Endpoints:**
   * Configuração da API & Health Checks: [`GiroRapido.Api/Program.cs`](../GiroRapido/GiroRapido.Api/Program.cs)
   * Controller de Ingestão: [`GiroRapido.Api/Controllers/IngestionController.cs`](../GiroRapido/GiroRapido.Api/Controllers/IngestionController.cs)
   * Controller da BuyList: [`GiroRapido.Api/Controllers/BuyListController.cs`](../GiroRapido/GiroRapido.Api/Controllers/BuyListController.cs)
   * Controller de Busca de Veículos: [`GiroRapido.Api/Controllers/VehiclesController.cs`](../GiroRapido/GiroRapido.Api/Controllers/VehiclesController.cs)
3. **Serviços de Background & Mensageria:**
   * Workers em Segundo Plano: [`GiroRapido.Infrastructure/BackgroundServices`](../GiroRapido/GiroRapido.Infrastructure/BackgroundServices)
4. **Frontend (React / TypeScript / Vite):**
   * Ponto de Entrada: [`frontend/src/App.tsx`](../frontend/src/App.tsx)
   * Cliente HTTP (Axios): [`frontend/src/services/api.ts`](../frontend/src/services/api.ts)
   * Tela Principal: [`frontend/src/pages/Dashboard.tsx`](../frontend/src/pages/Dashboard.tsx)

---

## 🛠️ 2. Como Rodar a Stack Completa Localmente

### Modo Produção via Docker Compose (Recomendado)
```bash
cp .env.example .env
docker compose -f docker-compose.prod.yml up -d --build
```
Isso inicia:
* **PostgreSQL 16** (com healthcheck interno)
* **Redis 7** (com healthcheck interno)
* **GiroRapido API (.NET 9)** rodando na porta `8080` com endpoints `/health`, `/health/live` e `/health/ready`.

### Validação E2E da Ingestão:
```bash
./scripts/test-ingest.sh http://localhost:8080 SUA_CHAVE_SECRETA
```

---

## 📋 3. Backlog de Tarefas Práticas

### ✅ FASE 1: CONCLUÍDA

#### 📌 Card FULLSTACK-01: Ingestão E2E e Idempotência
* **Status:** ✅ Concluído
* **Entrega:**
  * Implementado método `UpdateDetails` na entidade `DealerListing`.
  * Upsert idempotente no `IngestListingsCommandHandler` por `(SourcePortal, ExternalId)`.
  * Criação do script de teste de carga e upsert `scripts/test-ingest.sh`.

#### 📌 Card FULLSTACK-02: Auditoria de Segurança, CORS e Variáveis de Ambiente
* **Status:** ✅ Concluído
* **Entrega:**
  * Política CORS configurável via `Cors:AllowedOrigins` ou fallback de dev.
  * Validação fail-fast no startup da API para `ApiKeySettings:SecretKey` e `ConnectionStrings:DefaultConnection`.
  * `ApiKeyAttribute` atualizado retornando `401 Unauthorized` (ausente) e `403 Forbidden` (inválido).
  * Criação de `appsettings.Production.json` e `.env.example`.

#### 📌 Card FULLSTACK-03: Dockerfile & Orquestração de Produção
* **Status:** ✅ Concluído
* **Entrega:**
  * Dockerfile multi-stage Alpine para .NET 9 (tamanho final ~190 MB, usuário não-root `giro`, `curl` instalado).
  * Criação de `docker-compose.prod.yml` com health checks integrados.

#### 📌 Card FULLSTACK-04: Health Checks & Resiliência
* **Status:** ✅ Concluído
* **Entrega:**
  * Endpoints `/health` (JSON detalhado), `/health/live` e `/health/ready` integrados com PostgreSQL e Redis.
  * Política de retry exponencial Polly na conexão com o Redis.
  * Dead-letter / max-retries (3 tentativas) e descarte seguro no `ListingsIngestionWorker`.

---

### ✅ FASE 2: FINALIZAÇÃO DEPLOY-READY (CONCLUÍDA)

#### 📌 Card FULLSTACK-05: Limpeza de Segurança e Correção de Queries EF Core
* **Status:** ✅ Concluído ([`PROMPT/01-security-cleanup-and-query-fixes.md`](../PROMPT/01-security-cleanup-and-query-fixes.md))
* **Entrega:**
  * Removido `VehicleTesteController.cs` (eliminação de endpoint sem autenticação).
  * Adicionada ordenação determinística `.OrderByDescending(l => l.LastSeenAt)` em `DealerListingRepository.GetActiveListingsByRegionAsync`.
  * Removido atributo `version: '3.8'` obsoleto do `docker-compose.prod.yml`.

#### 📌 Card FULLSTACK-06: GiroEngineWorker e Persistência de Métricas (CRÍTICO)
* **Status:** ✅ Concluído ([`PROMPT/02-giro-engine-worker-and-persistence.md`](../PROMPT/02-giro-engine-worker-and-persistence.md))
* **Entrega:**
  * Implementado `RecalculateGiroMetricsCommand` e handler na Application.
  * Implementado `GiroEngineWorker` (BackgroundService periódico) na Infrastructure gravando em `giro_metrics`.
  * Criado `AdminController.cs` com rota `POST /api/v1/admin/recalculate-metrics`.
  * BuyList (`GET /api/v1/buylist/recommendations`) 100% operacional com dados reais e tags `HOT_BUY` / `GOOD_GIRO` / `SLOW_GIRO`.

#### 📌 Card FULLSTACK-07: Detecção de Remoção de Anúncios (Time-to-Sell Real)
* **Status:** ✅ Concluído ([`PROMPT/03-listing-removal-detection-worker.md`](../PROMPT/03-listing-removal-detection-worker.md))
* **Entrega:**
  * Criado `DetectRemovedListingsCommand` marcando anúncios inativos (>48h sem scraping) como `Sold` via `MarkAsSold`.
  * Implementado `ListingRemovalDetectionWorker` em background.
  * Exposta rota administrativa `POST /api/v1/admin/detect-removals`.

#### 📌 Card FULLSTACK-08: Logging JSON Estruturado e Resiliência de Migrations
* **Status:** ✅ Concluído ([`PROMPT/04-logging-and-fleet-provider-stub.md`](../PROMPT/04-logging-and-fleet-provider-stub.md))
* **Entrega:**
  * Configurado formatador de console JSON estruturado para ambiente de produção.
  * Adicionado loop de retry com backoff exponencial na auto-execução de migrations no startup.
  * Formalizado `StubFleetProvider` com logs de transparência e configuração no `appsettings.json`.
