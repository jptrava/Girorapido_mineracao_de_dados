# ⚡ GiroRápido - Inteligência de Liquidez Automotiva

O **GiroRápido** é uma plataforma moderna de inteligência de estoque e análise de liquidez automotiva projetada para lojistas e revendedores de veículos. O principal objetivo do sistema é otimizar o tempo de pátio dos automóveis e orientar decisões de compra pró-ativas com base em dados de mercado em tempo real.

A plataforma automatiza a captura de anúncios de portais como a Webmotors e calcula o **Score de Giro** por modelo/região a partir do histórico real de vendas observado (tempo médio de pátio e volume de vendas recentes), ajudando o lojista a identificar quais veículos têm maior liquidez na sua microrregião de atuação. Cruzamento com dados oficiais de frota/transferências (SENATRAN/FENABRAVE) e Tabela FIPE está no roadmap, ainda não implementado.

---

## 🏗️ Arquitetura do Sistema

O sistema é assíncrono por design, estruturado como um pipeline de ingestão orientado a eventos: o Scraper publica no Redis Stream e retorna imediatamente; o Worker consome, normaliza e persiste em segundo plano. Isso isola o scraping (lento, sujeito a bloqueios de portal) do processamento (rápido, mas dependente de banco), e cada lado pode falhar/reiniciar sem derrubar o outro.

### Diagrama de Fluxo

```mermaid
flowchart TD
    subgraph L1["Scraper (Node.js + TypeScript)"]
        SCRAPER["Scraper Webmotors\n(apps/scraper)"]
    end

    subgraph L2["Buffer Assíncrono (Redis Stream)"]
        REDIS[("girorapido:events\n(XADD em lote)")]
        SCRAPER -->|"publica direto via ioredis"| REDIS
    end

    subgraph L3["Worker (Java / Spring Boot)"]
        CONSUMER["RedisStreamConsumer\n(consumer group)"]
        NORMALIZER["VehicleNormalizer\n(fuzzy match: marca + modelo)"]
        JOBS["ListingRemovalDetectionJob /\nGiroEngineJob (@Scheduled)"]
        REDIS --> CONSUMER --> NORMALIZER
    end

    subgraph L4["Persistência (PostgreSQL)"]
        PG[("listings / model_market_metrics\n(apps/worker + apps/backend)")]
        NORMALIZER --> PG
        JOBS --> PG
    end

    subgraph L5["Backend (Java / Spring Boot)"]
        API["Web API REST\n(Auth + Ranking, JWT)"]
        PG --> API
    end

    subgraph L6["Frontend (React + Vite)"]
        UI["Landing + Cadastro + Dashboard do Lojista"]
        API --> UI
    end
```

### Detalhamento dos Componentes

1.  **Scraper (`apps/scraper`, Node.js + TypeScript):** raspa a API de listagem e de detalhe da Webmotors (via `got-scraping`, sem browser headless) e publica os veículos coletados diretamente no Redis Stream `girorapido:events` via `ioredis`. Suporta rodar como script self-hosted (`npm start`) ou como Apify Actor. Também inclui o **Verificador Ativo de Status** (`npm run check:status`), que checa URLs ativas no banco para detectar vendas e consolidar o time-to-sell (veja [apps/scraper/README.md](apps/scraper/README.md)).
2.  **Redis Stream (Buffer Assíncrono):** protege o banco de rajadas de escrita — o scraper só precisa do `XADD` confirmar (milissegundos), sem esperar o processamento terminar.
3.  **Worker (`apps/worker`, Java 21 + Spring Boot):** consome o stream via consumer group, normaliza "marca + modelo" para a forma canônica do catálogo (`VehicleNormalizer`, fuzzy match com Levenshtein + coeficiente de Dice) e persiste em `listings`. Também roda os jobs agendados (`ListingRemovalDetectionJob` marca anúncios como vendidos/fantasma; `GiroEngineJob` recalcula as métricas de mercado por modelo/região).
4.  **PostgreSQL:** fonte única de dados — as migrations (Flyway) vivem em `apps/backend`; o Worker só valida o schema (`ddl-auto=validate`), não o gerencia.
5.  **Backend (`apps/backend`, Java 21 + Spring Boot):** expõe a API REST de leitura (autenticação JWT e ranking/métricas) que alimenta o Dashboard. Não recebe anúncios via HTTP — a ingestão é 100% via Redis Stream.
6.  **Frontend (`apps/frontend`, React 19 + Vite):** landing page pública (`/`), cadastro (`/criar-conta`), login (`/login`) e dashboard do lojista (`/dashboard`, protegido por JWT), consumindo a API do Backend. Veja [Frontend: rotas e landing page](#frontend-rotas-e-landing-page).

---

## 🛠️ Tecnologias Utilizadas

### Backend & Worker
*   **Linguagem & Framework:** `Java 21` + `Spring Boot 3`
*   **Banco de Dados Relacional:** `PostgreSQL 16` (migrations via `Flyway`, mantidas em `apps/backend`)
*   **Persistência:** `Spring Data JPA` / `Hibernate`
*   **Fila:** `Redis Streams` (via `Spring Data Redis` / `StreamMessageListenerContainer`)
*   **Autenticação:** `JWT` (backend)
*   **Build:** `Maven`

### Scraper
*   **Runtime:** `Node.js 20+` + `TypeScript`
*   **HTTP:** `got-scraping` (sem browser headless)
*   **Cliente Redis:** `ioredis`
*   **Modos de execução:** self-hosted (`npm start`) ou `Apify Actor`

### Frontend
*   **Biblioteca Principal:** `React 19`
*   **Ferramenta de Build:** `Vite`
*   **Linguagem:** `TypeScript`

#### Frontend: rotas e landing page

| Rota | Página | Acesso |
| --- | --- | --- |
| `/` | Landing page comercial (`src/landing/`) | Pública |
| `/criar-conta` | Cadastro (`src/pages/SignupPage.tsx`), aceita `?plano=essencial\|revenda\|rede` | Pública |
| `/login` | Login | Pública |
| `/dashboard` | Dashboard do lojista | Autenticada (JWT) |

*   **Hero com sequência de frames:** os frames ficam em `apps/frontend/assets/car-frames/` (`frame-0001.webp` …). A quantidade é descoberta no build (`import.meta.glob`); basta trocar os arquivos. O carregador (`src/landing/frameSequence.ts`) baixa os arquivos comprimidos progressivamente e mantém só uma janela pequena de frames decodificados (16 no desktop, 10 no celular, 6 em aparelhos com pouca memória ou economia de dados, que também pulam um frame a cada dois). Com `prefers-reduced-motion`, a sequência nem é baixada: aparece o primeiro frame parado. Verificação rápida da lógica: `node --experimental-transform-types src/landing/frameSequence.check.ts`.
*   **Planos, preços e depoimentos são mock**, centralizados em `src/landing/content.ts`. Landing e cadastro leem desse arquivo.
*   **Cadastro:** usa `POST /auth/register` e, em seguida, `POST /auth/login` (o cadastro não devolve token).
*   **Pagamento:** ainda **não existe** no backend. `src/services/checkout.ts` sempre responde "indisponível" e documenta o ponto de integração futuro com Stripe (sessão criada no backend, redirect no frontend, confirmação via webhook). Nenhuma chave do Stripe fica no frontend. Passo a passo para ativar: [docs/INTEGRACAO_STRIPE.md](docs/INTEGRACAO_STRIPE.md).

### Infraestrutura
*   **Contêineres:** `Docker` e `Docker Compose` (`infrastructure/docker-compose.yml` para dev local, `docker-compose.prod.yml` para produção)
*   **Proxies de Scraping:** proxies residenciais rotativos (opcional, configurável via `PROXY_URLS`)

---

## 📂 Estrutura do Repositório

O projeto é configurado como um monorepo para facilitar o desenvolvimento integrado:

```text
GiroRapido/
├── apps/
│   ├── backend/                 # API REST (Java 21 + Spring Boot) — Auth + Ranking
│   │   └── src/main/resources/db/migration/   # Migrations Flyway (fonte única do schema)
│   ├── worker/                  # Consumer do Redis Stream + jobs agendados (Java 21 + Spring Boot)
│   ├── scraper/                 # Scraper Webmotors (Node.js + TypeScript)
│   └── frontend/                # Landing, cadastro e dashboard do lojista (React 19 + Vite)
│       └── assets/car-frames/   # Sequência de frames do hero da landing
├── infrastructure/
│   ├── docker-compose.yml       # Postgres + Redis para desenvolvimento local
│   ├── docker-compose.prod.yml  # Stack completa de produção (build de todos os apps)
│   ├── Dockerfile.{backend,worker,scraper,frontend}
│   └── run.dev.sh               # Sobe infra + backend + worker + frontend de uma vez
├── docs/                        # Guias e documentação de arquitetura
└── README.md                    # Documentação principal (este arquivo)
```

---

## ⚙️ Lógica de Ingestão e Regras de Negócio

### 1. Normalização por Fuzzy Matching
O mesmo veículo aparece com textos diferentes de portal para portal (ex: `"KICKS 1.6 FLEX XTRONIC"`). O `VehicleNormalizer` do Worker combina marca + modelo do payload do scraper, limpa ruído (combustível, câmbio, trims) e faz fuzzy match (Levenshtein + coeficiente de Dice sobre tokens) contra o catálogo de referência (`vehicle_models`), mapeando para a forma canônica (ex: `"Nissan Kicks"`). Abaixo do threshold de confiança, o anúncio é marcado como `NAO_CLASSIFICADO` em vez de arriscar um match errado.

### 2. Detecção de Time-to-Sell (Dias em Pátio)
*   **Início do pátio (`first_seen_at`):** usa a data real de publicação do anúncio quando o portal a expõe (`publishedAt`, extraído pelo scraper); na ausência dela, cai no fallback do momento da primeira coleta.
*   **Heartbeat (`last_seen_at`):** atualizado a cada coleta em que o anúncio ainda aparece — não há polling ativo de URL.
*   **Vendido (`sold_at`):** o `ListingRemovalDetectionJob` roda periodicamente e marca como `SOLD` qualquer anúncio `ACTIVE` cujo `last_seen_at` ficou mais antigo que 3× o intervalo esperado entre coletas (ausência sustentada = presumidamente vendido).
*   **Cálculo:** tempo de pátio = `sold_at - first_seen_at`.

### 3. Filtro de Anúncios Fantasmas
Anúncios sem nenhuma atualização por mais de **60 dias** são marcados como `is_ghost = true` pelo mesmo job e excluídos dos cálculos de tempo médio de pátio (`GiroEngineJob`), pois podem representar veículos já vendidos que o anunciante esqueceu de retirar.

### 4. Fórmula do Score de Giro
Calculada pelo `GiroEngineJob`, por modelo normalizado + localização:

$$\text{score} = \frac{\text{vendas\_7d} \times 0.6 + \text{vendas\_30d} \times 0.4}{\text{tempo\_médio\_de\_pátio} + 5}$$

Quanto menor o tempo médio de pátio e maior o volume de vendas recentes, maior o score — a constante de suavização (5) evita que um único carro vendido em 1 dia domine o ranking. Detalhes completos das regras (incluindo os buckets HOT_BUY/GOOD_GIRO/SLOW_GIRO) estão documentados no skill `giro-score-rules`.

---

## 🌐 Como Executar no Servidor (Deploy em Produção)

Para subir a stack completa em um servidor de produção (onde cada componente roda em container Docker isolado e pode ser inicializado individualmente), siga o guia detalhado em **[SERVER_SETUP.md](SERVER_SETUP.md)**.

### Resumo rápido no servidor:

1. **Configurar variáveis de ambiente:**
   ```bash
   cp infrastructure/.env.example .env
   nano .env   # Defina POSTGRES_PASSWORD e API_SECRET_KEY
   ```

2. **Validar pré-requisitos:**
   ```bash
   ./deploy/00-check-prereqs.sh
   ```

3. **Subir os serviços individualmente (na ordem recomendada):**
   ```bash
   ./deploy/01-infra.sh       # PostgreSQL 16 e Redis 7 (aguarda healthchecks)
   ./deploy/02-backend.sh     # Backend API (aplica migrations Flyway automaticamente)
   ./deploy/03-worker.sh      # Worker (consome Redis Stream girorapido:events)
   ./deploy/04-frontend.sh    # Frontend Dashboard (Nginx + React na porta 80)
   ```

4. **Ou gerenciar tudo pelo Menu Interativo:**
   ```bash
   ./deploy/menu.sh
   ```

5. **Rotinas sob demanda (Scraper e Verificador):**
   ```bash
   ./deploy/05-scraper.sh     # Coleta anúncios da Webmotors
   ./deploy/06-checker.sh     # Verifica quais anúncios foram vendidos/removidos
   ./deploy/status.sh         # Diagnóstico geral e métricas de banco/fila
   ```

> 📖 Para instruções completas sobre agendamento via **Cron**, configuração de **HTTPS com Nginx/Certbot**, verificação de logs e solução de problemas, consulte o documento completo: **[SERVER_SETUP.md](SERVER_SETUP.md)**.

---

## 🚀 Como Executar o Projeto Localmente

### Pré-requisitos
*   **Docker** e **Docker Compose**
*   **JDK 21** (backend e worker são Java 21 + Spring Boot / Maven — evite JDKs GraalVM como `java` padrão, veja nota abaixo)
*   **Node.js 18+** e **npm** (frontend e scraper)

> ⚠️ **Nota sobre GraalVM:** se o `java` padrão da sua máquina for um GraalVM (`java -version` menciona "GraalVM"), os testes do worker que usam mocks do Mockito falham com `Could not initialize inline Byte Buddy mock maker` — é uma limitação de detecção de versão do GraalVM, não do projeto. `apps/worker/scripts/test.sh` detecta isso e troca automaticamente para um OpenJDK "normal" se encontrar um instalado; senão, aponte `JAVA_HOME` para um JDK 21 Temurin/OpenJDK antes de rodar `mvn test`. Rodar a aplicação (`spring-boot:run`) não é afetado.

### Opção rápida: subir tudo de uma vez

```bash
./infrastructure/run.dev.sh
```
Sobe Postgres + Redis (Docker), Backend, Worker, popula dados de teste (seed) e sobe o Frontend — nessa ordem, aguardando cada serviço ficar pronto antes do próximo. Ao final, mostra as URLs de acesso. `Ctrl+C` encerra todos os processos locais (os containers Docker continuam de pé).

O Scraper **não** é iniciado por esse script — ele roda uma raspagem e termina, não é um serviço de longa duração (veja Passo 4).

### Opção manual: passo a passo

#### Passo 1: Infraestrutura (PostgreSQL e Redis)
```bash
docker compose -f infrastructure/docker-compose.yml up -d
```
*   **PostgreSQL** em `localhost:5432` (banco: `girorapido_db`, user/pass: `postgres`)
*   **Redis** em `localhost:6379`

#### Passo 2: Backend (aplica as migrations)
```bash
cd apps/backend
cp .env.example .env   # na primeira vez
./scripts/dev.sh
```
*   API REST em `http://localhost:8080` — Swagger UI em `/swagger-ui.html`.
*   Na primeira execução, o Flyway aplica as migrations e cria o schema.
*   As migrations foram consolidadas em uma única `V1__initial_schema.sql` (antes V1, V2 e V3), já que ainda não houve deploy. Se o seu banco local foi criado com as migrations antigas, o Flyway vai recusar subir. Como os dados locais são mock, recrie o schema e rode o seed de novo:
    ```bash
    docker exec girorapido-postgres psql -U postgres -d girorapido_db -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
    ./scripts/dev.sh        # aplica a V1 consolidada
    ./scripts/seed.sh       # em outro terminal, com o backend no ar
    ```

#### Passo 3: Worker (consome o Redis Stream)
Em outro terminal — **depois** do Backend já estar de pé (o Worker só valida o schema, não o cria):
```bash
cd apps/worker
cp .env.example .env   # na primeira vez
./scripts/dev.sh
```
*   Não expõe porta HTTP — acompanhe pelos logs no terminal (`Redis Stream consumer started...`).

#### Passo 4: Scraper (execução única)
Em um terceiro terminal:
```bash
cd apps/scraper
npm install
npm start
```
*   Publica os veículos coletados direto no Redis Stream `girorapido:events`.
*   Para testes rápidos, ajuste `"maxItems"` em `apps/scraper/input.json`, ou use `npm run scrape:dry` para rodar sem publicar nada (só imprime o resultado).

#### Passo 5: Frontend (React)
```bash
cd apps/frontend
npm install
npm run dev
```
*   Landing page em `http://localhost:5173/`, cadastro em `/criar-conta`, dashboard em `/dashboard`.

### Verificando o fluxo de ingestão
```bash
# Mensagens acumuladas na fila
docker exec -it girorapido-redis redis-cli XLEN girorapido:events

# Últimos anúncios persistidos
docker exec -it girorapido-postgres psql -U postgres -d girorapido_db \
  -c "SELECT external_id, portal, normalized_model, price, first_seen_at FROM listings ORDER BY first_seen_at DESC LIMIT 5;"
```
