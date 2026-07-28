# Roadmap e Etapas de Desenvolvimento - GiroRápido

> [!IMPORTANT]
> **Metodologia de Engenharia:** Este projeto segue rigorosamente os princípios de **Clean Architecture**, **CQRS com Mediator (Source Generator)**, **Desenvolvimento Guiado por Testes (TDD)** e **Desenvolvimento Guiado a Documentos (DDD / SDD)**.

---

## 1. Diretrizes Arquiteturais & Padrões de Projeto

```mermaid
graph TD
    subgraph Core["Core (Sem Dependências Externas)"]
        Domain["GiroRapido.Domain\n(Entidades, Value Objects, Eventos de Domínio)"]
        Application["GiroRapido.Application\n(CQRS: Commands, Queries, Handlers Mediator, DTOs)"]
        Application --> Domain
    end

    subgraph External["Camadas Externas"]
        Infra["GiroRapido.Infrastructure\n(EF Core, PostgreSQL, Redis, APIs Externa)"]
        Api["GiroRapido.Api\n(Controllers REST, Middlewares, Mediator Ingestion)"]
        Tests["GiroRapido.UnitTests / IntegrationTests\n(xUnit, FluentAssertions, NSubstitute/Moq - TDD)"]
    end

    Infra --> Application
    Api --> Application
    Tests --> Application
    Tests --> Domain
    Tests --> Infra
```

### Padrões Estabelecidos:
1. **Clean Architecture**: Separação estrita de responsabilidades em camadas (Domain -> Application -> Infrastructure -> Api).
2. **CQRS + Mediator**: Separação clara de Comandos (mutação de estado) e Consultas (leitura de dados), desacoplados via a biblioteca **Mediator** (de alta performance baseada em Source Generator).
3. **Desenvolvimento Guiado por Testes (TDD)**:
   - 🔴 **Red**: Escrever os testes unitários/integrados que falham descrevendo o comportamento esperado.
   - 🟢 **Green**: Escrever a implementação mínima necessária em Domain/Application/Infrastructure para aprovar o teste.
   - 🔵 **Refactor**: Otimizar e organizar o código mantendo os testes passando.
4. **Fluxo de Trabalho Guiado a Documentos**:
   1. **Solicitação de Tarefa**: O usuário seleciona a próxima tarefa no roadmap.
   2. **Proposta & Plano de Execução**: O assistente lê a documentação e elabora um plano técnico com especificações de DTOs, Handlers e Casos de Testes TDD.
   3. **Confirmação do Usuário**: O usuário aprova a execução do plano.
   4. **Execução TDD**: O assistente cria os testes primeiro (`dotnet test`), implementa a solução, valida a compilação e execução dos testes.
   5. **Atualização do Roadmap**: O status da tarefa é marcado como concluído no roadmap.

---

## 2. Visão Geral das Fases de Desenvolvimento

```mermaid
timeline
    title Roadmap de Desenvolvimento GiroRápido MVP
    section Fase 1: Domínio Core & CQRS Setup
        Setup da Solução & Testes TDD : Criar projetos Clean Arch (Domain, Application, Infra, Tests)
        Modelagem de Entidades & Value Objects : Aggregates VehicleModel, DealerListing, GiroMetric
        Commands & Handlers de Domínio : Handlers Mediator com validação e TDD
        Configuração EF Core & Postgres : DbContext, Mappings Fluent API e Migrations
    section Fase 2: API Ingestão & Buffer Redis
        Command IngestListings : CQRS Command para rajada de anúncios
        Redis Stream Queue Service : Queue Service desacoplado na Infra
        Middleware & Security : API Key validation middleware
    section Fase 3: Scraping & Integradores n8n
        Workflow OLX n8n : Extrator JSON com proxy residencial
        Workflow Webmotors n8n : Extrator REST API com proxy residencial
    section Fase 4: Worker Engine & Processamento
        Worker Consumer Redis : BackgroundService processando a fila
        Sanitization & Normalizer Service : Algoritmo Fuzzy Match de modelos
        Time-to-Sell Detector : Detecção de anúncios removidos / vendidos
    section Fase 5: Motor de Inteligência & Dashboard REST
        GiroScoreCalculator : CQRS Query Handler do cálculo de Giro
        Endpoints REST BuyList & Search : Controllers REST consumindo Mediator
    section Fase 6: Frontend & Conexão UI
        Integração Dashboard UI : React/UI conectada com a API .NET
        Validação End-to-End : Testes de aceitação do lojista
```

---

## 3. Detalhamento Tarefa a Tarefa

### 🔹 FASE 1: Domínio Core, CQRS & Infraestrutura (Estimativa: 2 dias)
*   [x] **1.1.** Estruturar solução .NET com Clean Architecture & TDD:
    *   Criar/organizar os projetos: `GiroRapido.Domain`, `GiroRapido.Application`, `GiroRapido.Infrastructure`, `GiroRapido.Api`, `GiroRapido.UnitTests`.
    *   Instalar pacotes base: `Mediator.SourceGenerator` / `Mediator.Abstractions`, `FluentValidation`, `xUnit`, `FluentAssertions`, `NSubstitute`.
*   [x] **1.2.** Implementar entidades e Value Objects do domínio em `GiroRapido.Domain` via TDD:
    *   `VehicleModel` (ID, Brand, Model, Version, Year, FipeCode, Category)
    *   `DealerListing` (ID, SourcePortal, ExternalId, DealerName, Price, Mileage, RegionDDD, Status, FirstSeenAt, LastSeenAt)
    *   `GiroMetric` (ID, RegionDDD, VehicleModelId, TimeToSellDays, ActiveSupplyCount, SalesVolume30d, GiroScore)
*   [x] **1.3.** Implementar casos de uso base (CQRS Commands/Queries) em `GiroRapido.Application` via TDD usando `Mediator`.
*   [x] **1.4.** Configurar `GiroDbContext`, Mappings (Fluent API) e Entity Framework Core PostgreSQL em `GiroRapido.Infrastructure`.
*   [x] **1.5.** Gerar e aplicar Initial Migration do banco de dados.

### 🔹 FASE 2: API de Ingestão & Buffer Redis (Estimativa: 1.5 dias)
*   [x] **2.1.** Criar `IngestListingsCommand` e Handler com `Mediator` para receber rajadas do n8n via TDD.
*   [x] **2.2.** Implementar middleware de validação de API Key na camada `GiroRapido.Api`.
*   [x] **2.3.** Configurar conexão com Redis Stream e serviço `IRedisQueueService` em `GiroRapido.Infrastructure`.

### 🔹 FASE 3: Workflows de Scraping no n8n (Estimativa: 2 dias)
*   [x] **3.1.** Montar workflow no n8n para OLX via Firecrawl AI Extração.
*   [x] **3.2.** Configurar extração estruturada de JSON (JSON Schema) sem bloqueios do Cloudflare.
*   [x] **3.3.** Montar workflow no n8n para Webmotors & Mercado Livre.
*   [x] **3.4.** Testar envio de payloads reais para o webhook em .NET.

### 🔹 FASE 4: Worker Service de Processamento & Regras (Estimativa: 2.5 dias)
*   [x] **4.1.** Criar `BackgroundService` (.NET Worker) para consumo contínuo da fila Redis.
*   [x] **4.2.** Desenvolver o serviço de higienização e normalização de strings de veículos via TDD.
*   [x] **4.3.** Implementar rotina de detecção de anúncios removidos (cálculo de Time-to-Sell) via TDD.
*   [x] **4.4.** Implementar regra de isolamento de "Anúncios Fantasmas" (> 60 dias).

### 🔹 FASE 5: Motor de Inteligência & Endpoints REST (Estimativa: 2 dias)
*   [x] **5.1.** Implementar `CalculateGiroScoreQueryHandler` com `Mediator` (cruzamento Frota + Oferta + Tempo de Pátio) via TDD.
*   [x] **5.2.** Criar endpoint `GET /api/v1/buylist/recommendations` (ranking dos 20 mais quentes).
*   [x] **5.3.** Criar endpoint `GET /api/v1/vehicles/search` (consulta reativa de modelo).

### 🔹 FASE 6: Frontend & Conexão com Dashboard (Estimativa: 2 dias)
*   [ ] **6.1.** Conectar componentes do [dashboard_preview.html](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/Planos_dados_soltos/dashboard_preview.html) às rotas da API.
*   [ ] **6.2.** Validar exibição dos dados reais de Buy List e Time-to-Sell regional.
*   [ ] **6.3.** Realizar testes end-to-end de uso do lojista.
