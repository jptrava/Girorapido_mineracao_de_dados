# 🏛️ Giro Rápido — Arquitetura, Estrutura do Repositório e Guia de Desenvolvimento

> **Status do Repositório:** Atualizado e Refatorado (Agosto/2026)  
> **Linguagens & Tecnologias:** C# .NET 9, React 19, TypeScript, PostgreSQL 16, Redis 7, Docker  

---

## 🧭 1. Visão Geral e Propósito do Projeto

O **Giro Rápido** é uma plataforma SaaS B2B de ingestão, higienização, processamento analítico e inteligência de mercado automotivo voltada para **lojistas de veículos seminovos e revendas**.

### O Problema do Negócio
Lojistas de veículos enfrentam alto risco de capital parado ao comprar carros que têm baixo giro ou que demoram muito para vender na região. Avaliações reativas deixam a loja vulnerável a estoques encalhados e concorrência saturada.

### A Solução do Giro Rápido
O sistema monitora o mercado B2C concorrente via Web Scraping (portais OLX e Webmotors) e gera uma **Buy List Pró-Ativa** (*Lista de Compras Inteligente*). O algoritmo classifica modelos pelo **GiroScore** (`HOT_BUY`, `GOOD_GIRO`, `SLOW_GIRO`), calculando métricas fundamentais como:
* **Time-to-Sell (Tempo Médio de Pátio):** Dias entre o primeiro scraping do anúncio e a sua saída do ar (venda).
* **Volume de Saídas (Últimos 30 dias):** Velocidade de vendas na região por modelo.
* **Densidade de Concorrência Local:** Volume de anúncios ativos do mesmo modelo em lojas vizinhas.

---

## 🏗️ 2. Arquitetura do Sistema (Fluxo de Ponta a Ponta)

O sistema adota os princípios de **Clean Architecture** e um pipeline **orientado a eventos e assíncrono por design**:

```mermaid
flowchart TD
    subgraph INGESTAO["1. Ingestão & Buffer (Baixa Latência)"]
        SCRAPERS["n8n / Scrapers"] -->|POST /api/v1/ingest/listings| API["Backend API (apps/backend/src/Api)"]
        API -->|Enqueue < 5ms| REDIS[("Redis Stream")]
    end

    subgraph WORKERS["2. Processamento Assíncrono (apps/worker)"]
        REDIS -->|XREADGROUP / Consume| INGEST_WORKER["ListingsIngestionWorker"]
        GIRO_ENGINE["GiroEngineWorker (CRON 30m)"]
        REMOVAL_WORKER["ListingRemovalDetectionWorker (CRON 6h)"]
    end

    subgraph DATA_PROCESSING["3. Núcleo de Processamento (apps/data-processing)"]
        NORMALIZER["VehicleNormalizerService (Fuzzy Match / FIPE)"]
        CALCULATOR["TimeToSellCalculatorService"]
        FLEET["StubFleetProvider"]
        INGEST_WORKER --> NORMALIZER
        GIRO_ENGINE --> CALCULATOR
        GIRO_ENGINE --> FLEET
    end

    subgraph STORAGE["4. Persistência de Dados"]
        INGEST_WORKER -->|Upsert Idempotente| PG[("PostgreSQL 16")]
        GIRO_ENGINE -->|Grava Métricas Consolidadas| PG
        REMOVAL_WORKER -->|Marca Vendidos / Fantasmas| PG
    end

    subgraph PRESENTATION["5. Camada de Apresentação"]
        PG -->|Consultas Otimizadas / BuyList| API
        API -->|REST API JSON| FRONTEND["Dashboard React / Vite (apps/frontend)"]
    end
```

### Princípios Arquiteturais Fundamentais:
1. **API HTTP Leve e Rápida:** O endpoint de ingestão `/api/v1/ingest/listings` valida os dados de transporte e enfileira no Redis Stream em **menos de 5ms**, respondendo imediatamente aos scrapers sem travar conexões.
2. **Isolamento de Responsabilidades do Worker:** Os workers em background consomem mensagens, aplicam retries, dead-letter de descarte e coordenam os casos de uso.
3. **Núcleo de Processamento Reutilizável:** Normalizações de strings, deduplicações por Levenshtein e cálculos de tempo de pátio residem em `apps/data-processing`, podendo ser consumidos tanto pelo Worker quanto por rotinas da API.
4. **Sem Mocks no Frontend:** O dashboard React consome dados reais da API REST, tratando estados vazios e de carregamento de forma nativa.

---

## 📁 3. Estrutura de Diretórios e Papel de Cada Domínio

A árvore de diretórios do repositório está organizada no formato monorepo modular:

```text
GiroRapido/
├── GiroRapido.sln                     # Solução .NET centralizadora
├── README.md
├── .gitignore                         # Regras globais de proteção para .env
├── .env.example                       # Exemplo de variáveis raiz
│
├── apps/                              # Aplicações do Ecossistema
│   │
│   ├── backend/                       # API HTTP & Camada de Aplicação Core
│   │   ├── src/
│   │   │   ├── Api/                   # Entrypoint Web API REST (ASP.NET Core .NET 9)
│   │   │   │   ├── Controllers/       # Ingestion, BuyList, Vehicles, Admin
│   │   │   │   ├── Attributes/        # ApiKeyAttribute (Autenticação)
│   │   │   │   ├── Program.cs         # Startup, HealthChecks, CORS, Migrações
│   │   │   │   └── Api.csproj
│   │   │   ├── Application/           # Casos de Uso e Orquestração (Mediator)
│   │   │   │   ├── Ingestion/         # Commands/Queries de Ingestão de Anúncios
│   │   │   │   ├── GiroMetrics/       # Cálculo de GiroScore e BuyList
│   │   │   │   ├── DealerListings/    # Detecção de Remoção e Cadastro
│   │   │   │   ├── VehicleModels/     # Catálogo e Busca de Modelos
│   │   │   │   └── Application.csproj
│   │   │   ├── Domain/                # Regras de Negócio Puras & Entidades
│   │   │   │   ├── Entities/          # DealerListing, GiroMetric, VehicleModel
│   │   │   │   ├── Enums/             # ListingStatus (Active, Sold, Ghost)
│   │   │   │   └── Domain.csproj
│   │   │   └── Infrastructure/        # Banco de Dados & Serviços Externos
│   │   │       ├── Persistence/       # GiroDbContext, Mapeamentos EF Core
│   │   │       ├── Repositories/      # DealerListingRepository, GiroMetricRepository, etc.
│   │   │       ├── Migrations/        # Migrações versionadas do PostgreSQL
│   │   │       ├── Services/          # RedisQueueService (StackExchange.Redis)
│   │   │       └── Infrastructure.csproj
│   │   ├── tests/                     # Testes Unitários de Backend
│   │   │   ├── Api/
│   │   │   ├── Application/
│   │   │   ├── Domain/
│   │   │   ├── Infrastructure/
│   │   │   ├── Services/
│   │   │   └── GiroRapido.UnitTests.csproj
│   │   └── .env.example
│   │
│   ├── worker/                        # Aplicação Executável de Background Workers
│   │   ├── src/
│   │   │   └── Worker/
│   │   │       ├── BackgroundServices/# ListingsIngestionWorker, GiroEngineWorker, RemovalWorker
│   │   │       ├── Program.cs         # Host, Logging Estruturado JSON, Injeção DI
│   │   │       ├── appsettings.json
│   │   │       └── Worker.csproj
│   │   └── .env.example
│   │
│   ├── data-processing/               # Biblioteca de Higienização e Fórmulas de BI
│   │   ├── src/
│   │   │   └── DataProcessing/
│   │   │       ├── Normalization/     # VehicleNormalizerService, LevenshteinHelper
│   │   │       ├── Metrics/           # TimeToSellCalculatorService, TimeToSellResult
│   │   │       ├── Fleet/             # IFleetProvider, StubFleetProvider
│   │   │       ├── DependencyInjection.cs
│   │   │       └── DataProcessing.csproj
│   │   └── .env.example
│   │
│   └── frontend/                      # Interface Web do Usuário (Lojista)
│       ├── src/
│       │   ├── components/            # BuyListTable, DetailCard, KPICards, Header, etc.
│       │   ├── pages/                 # Dashboard.tsx (Visão geral de métricas e Buy List)
│       │   ├── services/              # api.ts (Cliente Axios conectado na API REST)
│       │   ├── types/                 # DTOs e Tipos TypeScript do Domínio
│       │   ├── App.tsx
│       │   └── main.tsx
│       ├── package.json
│       ├── vite.config.ts
│       └── .env.example
│
├── infrastructure/                    # Docker e Arquivos de Orquestração
│   ├── docker-compose.yml             # Compose de Desenvolvimento (Postgres + Redis)
│   ├── docker-compose.prod.yml        # Compose de Produção Completo
│   ├── Dockerfile.backend             # Multi-stage Alpine para a API
│   ├── Dockerfile.worker              # Multi-stage Alpine para o Worker
│   ├── Dockerfile.frontend            # Multi-stage Alpine com Nginx para o Frontend
│   └── .env.example
│
├── shared/                            # Contratos & Primitivos Compartilhados
│   ├── common/
│   └── contracts/
│
├── docs/                              # Documentações e Guias de Desenvolvimento
│   ├── ARQUITETURA_E_REPOSITORIO.md
│   ├── GUIA_DEV_FULLSTACK.md
│   └── GUIA_DEV_DADOS.md
│
└── scripts/                           # Scripts de Teste e Automação
    └── test-ingest.sh                 # Validação E2E de carga de anúncios
```

---

## 👥 4. Onde Cada Perfil de Desenvolvedor Deve Codificar

Para manter a clareza e evitar acoplamento indevido, cada membro do time atua em áreas delimitadas:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   MAPEAMENTO DE ATUAÇÃO                                │
├───────────────────────────────┬────────────────────────────────────────────────────────┤
│ PERFIL                        │ DIRETÓRIOS & ESCOPO DE CÓDIGO                         │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 🚀 DevOps / Infraestrutura    │ • infrastructure/ (Dockerfiles, compose, redes)       │
│                               │ • Scripts de CI/CD e automação                         │
│                               │ • Gerenciamento de segredos e .env.example             │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 💻 Software Engineer (Backend)│ • apps/backend/src/Api/ (Controllers, filtros, auth)   │
│                               │ • apps/backend/src/Application/ (Commands & Queries)   │
│                               │ • apps/backend/src/Domain/ (Entidades e regras)        │
│                               │ • apps/backend/src/Infrastructure/ (EF Core & Redis)   │
│                               │ • apps/backend/tests/ (Testes de unidade e integração) │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 📊 Engenheiro de Dados / BI   │ • apps/data-processing/ (Algoritmos de normalização)   │
│                               │ • apps/data-processing/Metrics/ (Fórmula GiroScore)    │
│                               │ • apps/worker/ (Frequência e rotinas dos Workers)      │
│                               │ • apps/backend/src/Infrastructure/Migrations/ (Schema) │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 🎨 Frontend Developer         │ • apps/frontend/src/ (Componentes, Páginas, CSS)       │
│                               │ • apps/frontend/src/services/api.ts (Endpoints Axios)  │
│                               │ • apps/frontend/src/types/ (Tipagem TypeScript)        │
└───────────────────────────────┴────────────────────────────────────────────────────────┘
```

---

## ⚙️ 5. Como Executar o Projeto Localmente

### Pré-requisitos
* **Docker & Docker Compose**
* **.NET 9 SDK** (caso queira rodar os binários fora do container)
* **Node.js 20+** e **npm** (para o Frontend)

---

### Opção 1: Modo Produção Completo via Docker Compose (Recomendado)

Sobe todos os serviços (Postgres 16, Redis 7, Backend API e Worker) com health checks automáticos:

```bash
# 1. Copiar as variáveis de ambiente de infraestrutura
cp infrastructure/.env.example .env

# 2. Iniciar a stack completa em background
docker compose -f infrastructure/docker-compose.prod.yml up -d --build
```

* **Backend API:** Disponível em `http://localhost:8080` (Endpoints: `/health`, `/health/live`, `/health/ready`).
* **PostgreSQL:** Rodando na porta `5432`.
* **Redis:** Rodando na porta `6379`.

---

### Opção 2: Modo Desenvolvimento Híbrido (Docker + Local)

Ideal para desenvolvimento diário com hot-reload e depuração:

#### 1. Subir o Banco e o Redis via Docker:
```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

#### 2. Executar a API Backend:
```bash
dotnet run --project apps/backend/src/Api/Api.csproj
```
*(A API subirá na porta `5000` / `5001` e aplicará as migrações do banco automaticamente).*

#### 3. Executar o Worker de Background:
Em outro terminal:
```bash
dotnet run --project apps/worker/src/Worker/Worker.csproj
```

#### 4. Executar o Frontend React:
Em outro terminal:
```bash
cd apps/frontend
npm install
npm run dev
```
*(Acesse o Dashboard em `http://localhost:5173`).*

---

### 🧪 6. Como Executar os Testes e Validações

#### Execução dos Testes Unitários de Backend:
```bash
dotnet test apps/backend/tests/GiroRapido.UnitTests.csproj
```
*(Ou via container Docker):*
```bash
docker run --rm -v $(pwd):/src -w /src mcr.microsoft.com/dotnet/sdk:9.0-alpine dotnet test apps/backend/tests/GiroRapido.UnitTests.csproj
```

#### Build e Validação de Tipos do Frontend:
```bash
cd apps/frontend
npm run build
```

#### Teste E2E de Ingestão de Anúncios via Script:
```bash
./scripts/test-ingest.sh http://localhost:8080 giro_secret_key_n8n_2026
```

---

## 🔒 7. Segurança e Gestão de Variáveis de Ambiente

* **Nenhum arquivo `.env` com senhas ou segredos é versionado no Git.**
* O arquivo [`.gitignore`](../.gitignore) ignora qualquer variação de `.env` em todo o repositório, garantindo que apenas arquivos `.env.example` sejam comitados.
* Cada aplicação contém seu respectivo `.env.example` com placeholders autoexplicativos:
  * `apps/backend/.env.example`
  * `apps/worker/.env.example`
  * `apps/data-processing/.env.example`
  * `apps/frontend/.env.example`
  * `infrastructure/.env.example`
* Em ambiente de produção, a API possui validação *fail-fast* no startup, recusando-se a iniciar se a chave de API ou a connection string estiver com valores padrão de teste.
