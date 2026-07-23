# Arquitetura Macro e Camadas do Sistema - GiroRápido

> [!NOTE]
> **Visão de Engenharia:** Este documento especifica o desacoplamento arquitetural do GiroRápido. Adotamos os princípios de **Clean Architecture** e **Event-Driven Ingestion** para garantir alta concorrência, facilidade de manutenção e tolerância a falhas nos portais externos.

---

## 1. Visão Geral das 6 Camadas do Sistema

```mermaid
flowchart TD
    subgraph L1["Camada 1: Ingestão & Coleta (n8n + Proxies Residenciais)"]
        N8N["n8n Workflow Engine"]
        PROXIES["Proxies Residenciais Rotativos"]
        SCRAPERS["Scraping OLX / Webmotors"]
        N8N --- PROXIES
        N8N --- SCRAPERS
    end

    subgraph L2["Camada 2: Buffer Assíncrono & Fila (Redis Queue)"]
        WEBHOOK["POST /api/v1/ingest/listings"]
        REDIS[("Fila Redis Stream (Buffer Fast Insert)")]
        SCRAPERS --> WEBHOOK --> REDIS
    end

    subgraph L3["Camada 3: Worker & Higienização em 2º Plano (.NET Worker)"]
        WORKER[".NET BackgroundWorker"]
        SANITIZER["Higienizador de Strings (C#)"]
        DELETER["Detector de Remoção (Venda)"]
        REDIS --> WORKER
        WORKER --- SANITIZER
        WORKER --- DELETER
    end

    subgraph L4["Camada 4: Persistência de Dados (Datastores)"]
        PG[("PostgreSQL\n(Anúncios Higienizados & Frota)")]
        MONGO[("MongoDB / Staging\n(JSONs Brutos para Auditoria)")]
        WORKER --> PG
        WORKER --> MONGO
    end

    subgraph L5["Camada 5: Motor de Inteligência de Giro (Giro Engine)"]
        ENGINE["Giro Intelligence Engine"]
        PG --> ENGINE
        ENGINE -->|"Atualiza Métricas & BuyList"| PG
    end

    subgraph L6["Camada 6: API & Frontend (.NET API + React)"]
        API["Web API REST (.NET 9)"]
        UI["Dashboard React / UI Lojista"]
        PG --> API --> UI
    end
```

---

## 2. Detalhamento Técnico das Camadas

### Camada 1: Ingestão & Coleta Externa
*   **Papel:** Raspagem agendada diária e consumo de APIs externas.
*   **Componentes:** 
    *   **n8n:** Orquestra a execução das requisições via CRON (execução às 01:00 AM).
    *   **Proxy Rotativo:** Redireciona cada requisição HTTP por um IP residencial brasileiro diferente.
    *   **Saída:** JSON padronizado com anúncios brutos enviado via HTTP Webhook.

### Camada 2: Buffer Assíncrono & Filas (Redis)
*   **Papel:** Receber rajadas de dados do n8n sem travar a API nem sobrecarregar o banco de dados.
*   **Componentes:**
    *   **Endpoint `/api/v1/ingest`:** Valida o Token de autenticação do n8n e insere a mensagem na fila Redis em < 5ms.
    *   **Fila Redis (`listings:raw`):** Garante tolerância a picos de tráfego de até 100.000 anúncios/hora.

### Camada 3: Processamento & Workers (.NET 8 Worker Service)
*   **Papel:** Consumir a fila Redis em segundo plano, higienizar e normalizar strings de veículos.
*   **Funções Principais:**
    *   **Normalização de Strings:** Mapear *"Gol 1.0 G6"*, *"Gol Trendline 1.0"* e *"Gol 2015 1.0"* para uma chave unificada de modelo/versão.
    *   **Detecção de Venda (Time-to-Sell):** Se um anúncio que estava ativo ontem não for visto por 3 execuções consecutivas, marca como **Vendido** e calcula a diferença de dias.

### Camada 4: Core Domain & Regras de Negócio (`GiroRapido.Domain`)
*   **Papel:** Executar as fórmulas matemáticas do **Score de Giro** e classificar o inventário regional.
*   **Regras Implementadas:**
    *   Cálculo do Tempo de Pátio B2C (Mediana de dias em estoque na microrregião).
    *   Cálculo da Densidade da Concorrência (Quantidade de veículos ativos equivalentes nas lojas da região).
    *   Cruzamento com base FENABRAVE e SENATRAN para determinar a demanda real.

### Camada 5: Armazenamento (PostgreSQL + MongoDB)
*   **PostgreSQL:**
    *   Tabelas: `Vehicles`, `MarketRegions`, `DealerListings`, `GiroMetrics`, `BuyListRecommendations`.
*   **MongoDB (ou tabela Staging JSONB):**
    *   Armazena o payload bruto extraído da OLX/Webmotors para auditoria e retreinamento de algoritmos futuros.

### Camada 6: API REST & Frontend (.NET API + React)
*   **Web API .NET 8:** Fornece endpoints RESTful otimizados com cache HTTP para alimentar a interface.
*   **Endpoints Core:**
    *   `GET /api/v1/buylist/recommendations?regionId=12`
    *   `GET /api/v1/metrics/time-to-sell?vehicleId=xyz`
    *   `GET /api/v1/density/competitors?model=Polo&year=2022`
*   **Frontend UI:** Interface limpa focada na tomada de decisão imediata do lojista (conforme protótipo [dashboard_preview.html](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/Planos_dados_soltos/dashboard_preview.html)).
