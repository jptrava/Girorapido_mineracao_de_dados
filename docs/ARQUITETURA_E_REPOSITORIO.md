# 🏛️ Giro Rápido — Arquitetura, Estrutura do Repositório e Guia de Desenvolvimento

> **Status do Repositório:** Revisão de Arquitetura (Agosto/2026) — migração de C#/.NET para Node.js + Java, com achatamento da arquitetura do backend.
> **Linguagens & Tecnologias:** Node.js 20 + TypeScript (Scraper), Java 21 + Spring Boot (Worker & API), React 19, TypeScript, PostgreSQL 16, Redis 7, Docker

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

## 🏗️ 2. Arquitetura do Sistema

O sistema adota princípios de arquitetura em camadas simples (não Clean Architecture completa) e um pipeline **orientado a eventos e assíncrono por design**. A revisão de Agosto/2026 reduziu o número de linguagens/stacks e achatou o backend, alinhando a complexidade técnica ao perfil real do time.

```mermaid
flowchart TD
    subgraph INGESTAO["1. Ingestão & Buffer (Node.js/TypeScript)"]
        SCRAPERS["apps/scraper (Node.js + TS)"] -->|POST /api/v1/ingest/listings| API["Backend API (apps/backend - Java/Spring Boot)"]
        API -->|Enqueue < 5ms| REDIS[("Redis Stream")]
    end

    subgraph WORKER["2. Worker Unificado (apps/worker - Java, serviço único)"]
        REDIS -->|XREADGROUP / Consume| INGEST_JOB["ListingsIngestionJob"]
        GIRO_ENGINE["GiroEngineJob (Cron 30m)"]
        REMOVAL_JOB["ListingRemovalDetectionJob (Cron 6h)"]
        NORMALIZER["VehicleNormalizer (Fuzzy Match / FIPE)"]
        CALCULATOR["TimeToSellCalculator"]
        FLEET["FleetProvider"]
        INGEST_JOB --> NORMALIZER
        GIRO_ENGINE --> CALCULATOR
        GIRO_ENGINE --> FLEET
    end

    subgraph STORAGE["3. Persistência de Dados"]
        INGEST_JOB -->|Upsert Idempotente| PG[("PostgreSQL 16")]
        GIRO_ENGINE -->|Grava Métricas Consolidadas| PG
        REMOVAL_JOB -->|Marca Vendidos / Fantasmas| PG
    end

    subgraph PRESENTATION["4. Camada de Apresentação"]
        PG -->|Consultas Otimizadas / BuyList| API
        API -->|REST API JSON| FRONTEND["Landing + Dashboard React / Vite (apps/frontend)"]
    end
```

### Como deve funcionar a arquitetura (FONTE DE VERDADE)

- **Scraper (Node.js/TS)** → serviço isolado que roda o scraping nos locais definidos (OLX, Webmotors) e publica os anúncios coletados via API de ingestão, que enfileira no Redis. Isolado propositalmente: scraping é instável e evolui rápido (troca de seletores, bloqueios, etc.), então fica desacoplado do resto e na linguagem mais produtiva pra isso.
- **Worker (Java, serviço único)** → consome do Redis, normaliza os dados e calcula as métricas de giro, salvando no banco SQL. **Worker e Data-processing deixam de ser conceitos separados**: a normalização e os cálculos de GiroScore/Time-to-Sell vivem como pacotes internos do mesmo serviço Java (sem chamada de rede entre eles, sem outro processo pra operar). Contém os 3 jobs agendados: ingestão, cálculo de GiroScore (30 min) e detecção de remoção (6h).
- **Backend API (Java/Spring Boot)** → endpoints web que consomem do banco SQL e devolvem os dados já normalizados, mais o endpoint de ingestão usado pelo Scraper e autenticação por API Key. Arquitetura **achatada de propósito**: sem Mediator, sem separação em Domain/Application/Infrastructure — controller → service → repository, direto. A justificativa de Clean Architecture completa não se sustenta pro tamanho e complexidade real da API.
- **Frontend** → a plataforma acessada pelos lojistas, interface do SaaS. Sem mudanças na stack (React/Vite).

**Racional da mudança de stack:** o time não tinha fluência forte em C#, e a Clean Architecture original estava overengineered para o problema. A escolha de Java para o núcleo (Worker + API) aproveita a fluência já existente no time (Java médio/básico em 2 das 3 pessoas), e Node.js no Scraper aproveita o ecossistema mais maduro pra scraping (Playwright/Puppeteer), mantendo esse serviço isolado do resto por natureza. A mensageria via Redis Streams foi mantida — não há dor concreta reportada com Redis e o volume de mensagens não justifica migrar para RabbitMQ/Kafka agora; revisitar essa decisão se e quando houver evidência real de necessidade (perda de mensagens, falta de retry/dead-letter, etc.).

---

## 📁 3. Estrutura de Diretórios e Papel de Cada Domínio

A árvore de diretórios do repositório está organizada no formato monorepo modular:

```text
GiroRapido/
├── README.md
├── .gitignore                         # Regras globais de proteção para .env
├── .env.example                       # Exemplo de variáveis raiz
│
├── apps/                              # Aplicações do Ecossistema
│   │
│   ├── scraper/                       # Coleta de Anúncios (Node.js + TypeScript)
│   │   ├── src/
│   │   │   ├── sources/               # olx.ts, webmotors.ts — um módulo por portal
│   │   │   ├── ingest/                # cliente HTTP que envia pro Backend API
│   │   │   ├── scheduler.ts           # agendamento das rotinas de scraping
│   │   │   └── index.ts
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── .env.example
│   │
│   ├── worker/                        # Worker Unificado (Java + Spring Boot) — inclui a antiga "data-processing"
│   │   ├── src/main/java/com/girorapido/worker/
│   │   │   ├── jobs/                  # ListingsIngestionJob, GiroEngineJob (@Scheduled 30m), RemovalDetectionJob (@Scheduled 6h)
│   │   │   ├── processing/            # ex-"data-processing": módulos de normalização e métricas
│   │   │   │   ├── normalization/     # VehicleNormalizer, LevenshteinHelper
│   │   │   │   ├── metrics/           # TimeToSellCalculator, TimeToSellResult
│   │   │   │   └── fleet/             # FleetProvider, StubFleetProvider
│   │   │   ├── repository/            # Spring Data JPA repositories
│   │   │   ├── entity/                # DealerListing, GiroMetric, VehicleModel
│   │   │   ├── config/                # RedisConfig, DataSourceConfig
│   │   │   └── WorkerApplication.java
│   │   ├── src/test/java/com/girorapido/worker/
│   │   ├── pom.xml
│   │   └── .env.example
│   │
│   ├── backend/                       # API HTTP (Java + Spring Boot) — arquitetura achatada
│   │   ├── src/main/java/com/girorapido/api/
│   │   │   ├── controller/            # IngestionController, BuyListController, VehiclesController, AdminController
│   │   │   ├── service/               # regras de aplicação simples, sem Mediator/CQRS
│   │   │   ├── repository/            # Spring Data JPA (leitura)
│   │   │   ├── entity/                # DealerListing, GiroMetric, VehicleModel (compartilhadas com worker)
│   │   │   ├── security/              # ApiKeyAuthFilter
│   │   │   ├── config/                # SecurityConfig, CorsConfig
│   │   │   └── ApiApplication.java
│   │   ├── src/test/java/com/girorapido/api/
│   │   ├── pom.xml
│   │   └── .env.example
│   │
│   └── frontend/                      # Interface Web do Usuário (Lojista)
│       ├── assets/car-frames/         # Sequência de frames do hero da landing
│       ├── src/
│       │   ├── components/            # BuyListTable, DetailCard, KPICards, Header, etc.
│       │   ├── landing/               # Landing page (/), hero com canvas, conteúdo mock (content.ts)
│       │   ├── pages/                 # Dashboard.tsx (/dashboard), LoginPage.tsx, SignupPage.tsx (/criar-conta)
│       │   ├── services/              # api.ts (Cliente Axios), checkout.ts (fronteira de pagamento, ainda sem backend)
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
│   ├── Dockerfile.scraper             # Node.js Alpine
│   ├── Dockerfile.worker              # Java (Temurin) multi-stage
│   ├── Dockerfile.backend             # Java (Temurin) multi-stage
│   ├── Dockerfile.frontend            # Multi-stage Alpine com Nginx para o Frontend
│   └── .env.example
│
├── shared/                            # Contratos & Entidades Compartilhadas (Java, opcional)
│   └── common/                        # Entities/DTOs usados por worker e backend, evita duplicação
│
├── docs/                              # Documentações e Guias de Desenvolvimento
│   ├── ARQUITETURA_E_REPOSITORIO.md
│   ├── GUIA_DEV_FULLSTACK.md
│   └── GUIA_DEV_DADOS.md
│
└── scripts/                           # Scripts de Teste e Automação
    └── test-ingest.sh                 # Validação E2E de carga de anúncios
```

> **Nota sobre `shared/common`:** como Worker e Backend API são dois serviços Java separados que leem/escrevem a mesma base Postgres, vale extrair as entidades JPA (`DealerListing`, `GiroMetric`, `VehicleModel`) para um módulo compartilhado, evitando duplicar o mapeamento em dois lugares. Isso é opcional no início — pode começar duplicado e extrair quando a dor de manter os dois sincronizados aparecer.

---

## 👥 4. Onde Cada Perfil de Desenvolvedor Deve Codificar

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                   MAPEAMENTO DE ATUAÇÃO                                │
├───────────────────────────────┬────────────────────────────────────────────────────────┤
│ PERFIL                        │ DIRETÓRIOS & ESCOPO DE CÓDIGO                          │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 🚀 DevOps / Infraestrutura    │ • infrastructure/ (Dockerfiles, compose, redes)        │
│                               │ • Scripts de CI/CD e automação                         │
│                               │ • Gerenciamento de segredos e .env.example             │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 💻 Dev 01 — Rafael Mota       │ • apps/backend/ (API, controllers, security)           │
│                               │ • apps/worker/ (jobs, orquestração geral)              │
│                               │ • shared/common/ (entidades compartilhadas)            │
│                               │ • Revisão geral de arquitetura e PRs                   │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 🧑‍💻 Dev 02 - Leo               │ • apps/scraper/ (Node/TS, pouca sobreposição com Java) │
│                               │ • apps/frontend/ (apoio pontual, se necessário)        │
│                               │                                                        │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 📊 Dev Dados - Herba          │ • apps/worker/src/.../processing/ (normalização,       │
│                               │   métricas, GiroScore) — módulos simples, sem padrões  │
│                               │   corporativos pesados                                 │
│                               │ • apps/backend/.../Migrations (schema, junto ao time)  │
├───────────────────────────────┼────────────────────────────────────────────────────────┤
│ 🎨 Frontend (todos, com apoio)│ • apps/frontend/src/ (Componentes, Páginas, CSS)       │
│                               │ • apps/frontend/src/services/api.ts (Endpoints Axios)  │
│                               │ • apps/frontend/src/types/ (Tipagem TypeScript)        │
└───────────────────────────────┴────────────────────────────────────────────────────────┘
```

> Ponto de atenção: `apps/worker/.../processing` é onde o Dev Dados vai passar mais tempo, e é justamente Java — vale manter esse pacote com código bem simples (métodos estáticos/utilitários, pouca abstração) pra não virar barreira de produtividade. Se depois de um tempo isso se mostrar um gargalo real, migrar só esse pacote para Python é uma opção válida — mas não antecipar agora.

---

## ⚙️ 5. Como Executar o Projeto Localmente

### Pré-requisitos
* **Docker & Docker Compose**
* **Java 21 (JDK)** e **Maven** (caso queira rodar os binários fora do container)
* **Node.js 20+** e **npm** (para o Scraper e o Frontend)

---

### Opção 1: Modo Produção Completo via Docker Compose (Recomendado)

**OBS: com docker-compose não é necessário preencher cada .env individualmente no serviços, e vice-versa**

Sobe todos os serviços (Postgres 16, Redis 7, Scraper, Backend API e Worker) com health checks automáticos:

```bash
# 1. Copiar as variáveis de ambiente de infraestrutura
cp infrastructure/.env.example .env

# 2. Iniciar a stack completa em background
docker compose -f infrastructure/docker-compose.prod.yml up -d --build
```

* **Backend API:** Disponível em `http://localhost:8080` (Endpoints: `/health`, `/actuator/health/liveness`, `/actuator/health/readiness`).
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
cd apps/backend
mvn spring-boot:run
```
*(A API subirá na porta `8080` e aplicará as migrações do banco automaticamente via Flyway/Liquibase).*

#### 3. Executar o Worker de Background:
Em outro terminal:
```bash
cd apps/worker
mvn spring-boot:run
```

#### 4. Executar o Scraper:
Em outro terminal:
```bash
cd apps/scraper
npm install
npm run dev
```

#### 5. Executar o Frontend React:
Em outro terminal:
```bash
cd apps/frontend
npm install
npm run dev
```
*(Landing em `http://localhost:5173/`, cadastro em `/criar-conta`, Dashboard em `/dashboard`).*

---

### 🧪 6. Como Executar os Testes e Validações

#### Execução dos Testes de Backend e Worker:
```bash
cd apps/backend && mvn test
cd apps/worker && mvn test
```

#### Execução dos Testes do Scraper:
```bash
cd apps/scraper
npm test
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
  * `apps/scraper/.env.example`
  * `apps/worker/.env.example`
  * `apps/backend/.env.example`
  * `apps/frontend/.env.example`
  * `infrastructure/.env.example`
* Em ambiente de produção, a API possui validação *fail-fast* no startup, recusando-se a iniciar se a chave de API ou a connection string estiver com valores padrão de teste.

---

## 📝 8. Histórico de Decisões (ADR resumido)

| Data | Decisão | Motivo |
|---|---|---|
| Ago/2026 | Migrar de C#/.NET para Node.js (Scraper) + Java/Spring Boot (Worker, API) | Nenhum membro do time tinha fluência forte em C#; Java aproveita a fluência já existente (Dev 02 e, em menor grau, Dev Dados); Node.js é o padrão de mercado pra scraping |
| Ago/2026 | Unificar Worker e Data-processing em um único serviço Java | Evitar overhead de rede/deploy entre dois processos para o volume atual; simplicidade operacional para time de 3 pessoas |
| Ago/2026 | Achatar a arquitetura do Backend (remover Mediator/Clean Architecture completa) | Complexidade não se justificava para o escopo real da API (CRUD + auth simples sobre dados já normalizados) |
| Ago/2026 | Manter Redis Streams como mensageria | Sem dor concreta reportada; volume de mensagens não justifica RabbitMQ/Kafka; evitar infraestrutura nova sem necessidade comprovada |