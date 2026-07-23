# Roadmap e Etapas de Desenvolvimento - GiroRápido

> [!IMPORTANT]
> **Estratégia de Produto & Entrega de Valor:** Este roadmap adota a abordagem **Incremental & Orientada a Marcos**. Cada fase entrega um componente totalmente testado e funcional, permitindo validar o produto em ciclos curtos de desenvolvimento.

---

## 1. Visão Geral das Fases de Desenvolvimento

```mermaid
timeline
    title Roadmap de Desenvolvimento GiroRápido MVP
    section Fase 1: Domínio & Banco
        Modelagem de Entidades (.NET Domain) : Criar agregados Vehicle, Listing, GiroMetrics
        Configuração do PostgreSQL & Migrations : Subir container Postgres e rodar EF Core Migrations
    section Fase 2: Ingestão & Filas
        Endpoint Webhook Ingestão : Controller POST /api/v1/ingest com token
        Fila Redis & Buffer : Setup do Redis Stream e enfileiramento assíncrono
    section Fase 3: Scraping n8n
        Workflow OLX n8n : Extrator de JSON __NEXT_DATA__ com proxy rotativo
        Workflow Webmotors n8n : Extrator de API REST com proxy rotativo
    section Fase 4: Worker Engine
        Normalizador de Modelos : Algorithm Fuzzy Match de marcas e versões
        Calculador de Time-to-Sell : Algoritmo de mapeamento de remoção de anúncios
    section Fase 5: Inteligência & Buy List
        Score de Giro Regional : Fórmula combinada (Frota vs Oferta vs Tempo Pátio)
        API REST do Dashboard : Endpoints de Buy List e consulta por modelo
    section Fase 6: Frontend UI
        Integração com React/UI : Conectar o dashboard_preview.html com a API .NET
```

---

## 2. Detalhamento Tarefa a Tarefa

### 🔹 FASE 1: Domínio Core & Infraestrutura de Banco (Estimativa: 2 dias)
*   [ ] **1.1.** Implementar entidades do domínio em `GiroRapido.Domain`:
    *   `VehicleModel` (ID, Brand, Model, Version, Year, FipeCode)
    *   `DealerListing` (ID, SourcePortal, ExternalId, DealerName, Price, Mileage, RegionDDD, FirstSeenAt, LastSeenAt, Status)
    *   `GiroMetric` (ID, RegionDDD, VehicleModelId, TimeToSellDays, ActiveSupplyCount, SalesVolume30d, GiroScore)
*   [ ] **1.2.** Configurar DbContext e Entity Framework Core no PostgreSQL.
*   [ ] **1.3.** Criar e aplicar Initial Migration.

### 🔹 FASE 2: API de Ingestão & Buffer Redis (Estimativa: 1.5 dias)
*   [ ] **2.1.** Criar endpoint `POST /api/v1/ingest/listings` na Web API em .NET 8.
*   [ ] **2.2.** Implementar middleware de validação de API Key para segurança do n8n.
*   [ ] **2.3.** Configurar conexão com Redis e serviço `IQueueService` para enfileiramento rápido.

### 🔹 FASE 3: Workflows de Scraping no n8n (Estimativa: 2 dias)
*   [ ] **3.1.** Montar workflow no n8n para OLX (regiões DDD 11 e 12, carros até R$ 60 mil).
*   [ ] **3.2.** Configurar nó HTTP com credenciais do **Proxy Residencial Rotativo**.
*   [ ] **3.3.** Montar workflow no n8n para Webmotors.
*   [ ] **3.4.** Testar envio de payloads reais para o webhook em .NET.

### 🔹 FASE 4: Worker Service de Processamento & Regras (Estimativa: 2.5 dias)
*   [ ] **4.1.** Criar `BackgroundService` (.NET Worker) para consumo contínuo da fila Redis.
*   [ ] **4.2.** Desenvolver o serviço de higienização e normalização de strings de veículos.
*   [ ] **4.3.** Implementar rotina de detecção de anúncios removidos (cálculo de Time-to-Sell).
*   [ ] **4.4.** Implementar regra de isolamento de "Anúncios Fantasmas" (> 60 dias).

### 🔹 FASE 5: Motor de Inteligência & Endpoints REST (Estimativa: 2 dias)
*   [ ] **5.1.** Implementar classe `GiroScoreCalculator` (cruzamento de Frota + Oferta + Tempo de Pátio).
*   [ ] **5.2.** Criar endpoint `GET /api/v1/buylist/recommendations` (ranking dos 20 mais quentes).
*   [ ] **5.3.** Criar endpoint `GET /api/v1/vehicles/search` (consulta reativa de modelo).

### 🔹 FASE 6: Frontend & Conexão com Dashboard (Estimativa: 2 dias)
*   [ ] **6.1.** Conectar componentes do [dashboard_preview.html](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/Planos_dados_soltos/dashboard_preview.html) às rotas da API.
*   [ ] **6.2.** Validar exibição dos dados reais de Buy List e Time-to-Sell regional.
*   [ ] **6.3.** Realizar testes end-to-end de uso do lojista.
