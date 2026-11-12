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
        SCRAPER -->|"envelope v1 via ioredis\n(coleta + checker)"| REDIS
    end

    subgraph L3["Worker (Java / Spring Boot)"]
        CONSUMER["RedisStreamConsumer\n(consumer group, DLQ)"]
        NORMALIZER["ListingIngestionService\n(adapter por portal + catálogo aberto)"]
        JOBS["GiroEngineJob (SQL) /\nGhostDetectionJob (@Scheduled)"]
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

1.  **Scraper (`apps/scraper`, Node.js + TypeScript):** raspa a API de listagem e de detalhe da Webmotors (via `got-scraping`, sem browser headless) e publica os veículos coletados no Redis Stream `girorapido:events` via `ioredis`, no envelope v1 (`listing.observed`). Suporta rodar como script self-hosted (`npm start`) ou como Apify Actor. Também inclui o **Verificador Ativo de Status** (`npm run check:status`), que lê os anúncios ativos no banco, checa as URLs e publica `listing.alive` / `listing.removed` no mesmo stream (veja [apps/scraper/README.md](apps/scraper/README.md)).
2.  **Redis Stream (Buffer Assíncrono):** protege o banco de rajadas de escrita — o scraper só precisa do `XADD` confirmar (milissegundos), sem esperar o processamento terminar.
3.  **Worker (`apps/worker`, Java 21 + Spring Boot):** único escritor de `listings`. Consome o stream via consumer group (mensagem processada sai do stream; inválida vai para `girorapido:events:dlq`), traduz o payload com o adapter do portal (`WebmotorsAdapter`) e aplica um pipeline comum: catálogo aberto de modelos, regras de status (vendido, reativação, heartbeat) e histórico de preço. Jobs agendados: `GiroEngineJob` reconstrói `model_market_metrics` com um único SQL; `GhostDetectionJob` marca anúncios abandonados.
4.  **PostgreSQL:** fonte única de dados — as migrations (Flyway) vivem em `apps/backend`; o Worker só valida o schema (`ddl-auto=validate`), não o gerencia.
5.  **Backend (`apps/backend`, Java 21 + Spring Boot):** expõe a API REST de leitura (autenticação JWT; ranking, overview, detalhe, cidades e marcas, todos autenticados) que alimenta o Dashboard. Não recebe anúncios via HTTP — a ingestão é 100% via Redis Stream.
6.  **Frontend (`apps/frontend`, React 19 + Vite):** landing page pública (`/`), cadastro (`/create-account`), login (`/login`) e dashboard do lojista (`/dashboard`, protegido por JWT), consumindo a API do Backend. Veja [Frontend: rotas e landing page](#frontend-rotas-e-landing-page).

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
| `/create-account` | Cadastro (mesma `src/pages/AuthPage.tsx` do login, com troca de lado) | Pública |
| `/login` | Login | Pública |
| `/checkout/sucesso` | Retorno do Stripe: aguarda o webhook liberar o acesso | Pública |
| `/assinatura` | Assinatura inativa: assinar de novo ou gerenciar no portal do Stripe | Autenticada (JWT) |
| `/dashboard` | Dashboard do lojista | Autenticada (JWT) |

*   **Hero com sequência de frames:** os frames ficam em `apps/frontend/assets/car-frames/` (`frame-0001.webp` …). A quantidade é descoberta no build (`import.meta.glob`); basta trocar os arquivos. O carregador (`src/landing/frameSequence.ts`) baixa os arquivos comprimidos progressivamente e mantém só uma janela pequena de frames decodificados (16 no desktop, 10 no celular, 6 em aparelhos com pouca memória ou economia de dados, que também pulam um frame a cada dois). Com `prefers-reduced-motion`, a sequência nem é baixada: aparece o primeiro frame parado. Verificação rápida da lógica: `node --experimental-transform-types src/landing/frameSequence.check.ts`.
*   **Planos (Padrão R$ 99 e Ultimate R$ 249/mês) e depoimentos**, centralizados em `src/landing/content.ts` (depoimentos são mock). O valor cobrado vem dos preços no Stripe (`STRIPE_PRICE_STANDARD`/`STRIPE_PRICE_ULTIMATE`); o do arquivo é só exibição.
*   **Cadastro com pagamento:** `POST /billing/checkout` guarda o cadastro pendente e devolve a URL do Stripe Checkout. A conta só é criada pelo webhook `checkout.session.completed`, depois do pagamento. Não existe `POST /auth/register`.
*   **Acesso:** `/ranking/**` exige assinatura ativa (402 sem ela). `/billing/resubscribe` e `/billing/portal` permitem reassinar e gerenciar a assinatura. Nenhuma chave do Stripe fica no frontend. Passo a passo de configuração (teste e produção): [docs/stripe.md](docs/stripe.md).

### Infraestrutura
*   **Contêineres:** `Docker` e `Docker Compose` (`infrastructure/docker-compose.yml` para dev, `infrastructure/docker-compose.prod.yml` para produção; cada app tem seu `Dockerfile` e seu `.env`)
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
├── infrastructure/              # Só orquestração (cada app tem Dockerfile e .env próprios)
│   ├── docker-compose.yml       # Dev: Postgres, Redis, backend, worker e frontend (Vite)
│   └── docker-compose.prod.yml  # Produção: mesma stack, frontend servido por Nginx
├── docs/                        # dados.md (modelagem, worker, API, ideias) e SERVER_SETUP.md
└── README.md                    # Documentação principal (este arquivo)
```

---

## ⚙️ Lógica de Ingestão e Regras de Negócio

Especificação completa (schema, contrato do stream, regras de status, SQL das métricas e contrato da API): **[docs/dados.md](docs/dados.md)**.

### 1. Classificação de modelos (catálogo aberto)
Portais estruturados (Webmotors) já trazem marca e modelo separados: o worker canoniza (maiúsculas, sem acento) e o par entra sozinho no catálogo `vehicle_models` — nenhum modelo é barrado. Para portais de texto livre (futuros), o fuzzy match (Levenshtein + coeficiente de Dice sobre tokens) compara o título com o catálogo; abaixo do threshold de confiança o anúncio fica `NAO_CLASSIFICADO` e fora das métricas.

### 2. Detecção de Time-to-Sell (Dias em Pátio)
*   **Início do pátio:** `COALESCE(published_at, first_seen_at)` — data de publicação do portal quando existe (preenchida depois, se chegar atrasada), senão a primeira coleta.
*   **Heartbeat (`last_seen_at`):** atualizado a cada coleta (`listing.observed`) e a cada confirmação do checker (`listing.alive`).
*   **Vendido (`sold_at`):** o checker confirma com uma 2ª requisição que o anúncio saiu do ar e publica `listing.removed`; anúncio vendido que volta a aparecer é reativado. Evento atrasado nunca desfaz estado mais novo.
*   **Cálculo:** tempo de pátio = `sold_at − início do pátio` (durações negativas descartadas).

### 3. Filtro de Anúncios Fantasmas
Anúncios ativos não vistos há mais de **60 dias** são marcados como `is_ghost = true` pelo `GhostDetectionJob` e excluídos das métricas; voltam ao normal se forem vistos de novo.

### 4. Métricas do Ranking
O `GiroEngineJob` grava, por **modelo + ano + UF + cidade + período (7 ou 30 dias)** — mais as linhas "UF inteira" (`city = ''`) e "todos os anos" (`vehicle_year = 0`) —: estoque ativo, entradas e vendas no período, média e mediana de dias de pátio, idade do estoque e preços (médio e mediano, anunciado e de saída). O score de ordenação é:

$$\text{score} = \frac{\text{vendas no período}}{\text{média de dias de pátio} + 5}$$

A constante de suavização (5) evita que um único carro vendido em 1 dia domine o ranking; sem vendas no período, o score é 0.

---

## 🌐 Como Executar no Servidor (Deploy em Produção)

Para subir a stack completa em um servidor de produção (onde cada componente roda em container Docker isolado e pode ser inicializado individualmente), siga o guia detalhado em **[docs/SERVER_SETUP.md](docs/SERVER_SETUP.md)**.

### Resumo rápido no servidor:

1. **Preencher o `.env` de cada app** com os valores de produção (senha real nas connection strings, `SPRING_JWT_SECRET` forte):
   ```bash
   for app in backend worker scraper; do cp apps/$app/.env.example apps/$app/.env; done
   ```

2. **Subir a stack** (na primeira subida, a senha do Postgres vem do shell e deve ser a mesma das connection strings):
   ```bash
   POSTGRES_PASSWORD='...' docker compose -f infrastructure/docker-compose.prod.yml up -d --build
   ```
   A ordem é garantida pelo compose: Worker e Frontend só sobem com o Backend healthy (migrations aplicadas).

3. **Rotinas sob demanda (Scraper e Verificador):**
   ```bash
   # Execução em segundo plano (pode fechar o terminal):
   ./deploy.sh run-scraper     # Inicia o scraper
   ./deploy.sh logs-scraper    # Acompanha logs ao vivo

   ./deploy.sh run-checker     # Inicia o verificador de vendas
   ./deploy.sh logs-checker    # Acompanha logs ao vivo
   ```

> 📖 Para instruções completas sobre agendamento via **Cron**, configuração de **HTTPS com Nginx/Certbot**, verificação de logs e solução de problemas, consulte o documento completo: **[docs/SERVER_SETUP.md](docs/SERVER_SETUP.md)**.

---

## 🚀 Como Executar o Projeto Localmente

### Pré-requisitos
*   **Docker** e **Docker Compose**
*   **JDK 21** (backend e worker são Java 21 + Spring Boot / Maven — evite JDKs GraalVM como `java` padrão, veja nota abaixo)
*   **Node.js 18+** e **npm** (frontend e scraper)

> ⚠️ **Nota sobre GraalVM:** se o `java` padrão da sua máquina for um GraalVM (`java -version` menciona "GraalVM"), os testes do worker que usam mocks do Mockito falham com `Could not initialize inline Byte Buddy mock maker` — é uma limitação de detecção de versão do GraalVM, não do projeto. `apps/worker/scripts/test.sh` detecta isso e troca automaticamente para um OpenJDK "normal" se encontrar um instalado; senão, aponte `JAVA_HOME` para um JDK 21 Temurin/OpenJDK antes de rodar `mvn test`. Rodar a aplicação (`spring-boot:run`) não é afetado.

### Subir o ambiente

```bash
# Primeira vez: um .env por app, a partir do exemplo
for app in backend worker frontend scraper; do cp apps/$app/.env.example apps/$app/.env; done

docker compose -f infrastructure/docker-compose.yml up -d --build
apps/backend/scripts/seed.sh   # usuário de teste: admin@girorapido.com / admin1234
```
Sobe Postgres, Redis, Backend, Worker e Frontend. A ordem é garantida pelo compose: o Worker só sobe depois do Backend ficar healthy (é o Backend que aplica as migrations do Flyway).

*   Landing em `http://localhost:5173/`, cadastro em `/create-account`, dashboard em `/dashboard`. Vite com hot-reload: o código de `apps/frontend` é montado no container. Mudou o `package.json`? Rode `docker compose -f infrastructure/docker-compose.yml up -d --build -V frontend`.
*   Backend em `http://localhost:8080`, Swagger UI em `/swagger-ui.html`.
*   PostgreSQL em `localhost:5432` (banco `girorapido_db`, user/pass `postgres`), Redis em `localhost:6379`.
*   Backend e Worker rodam a partir da imagem: depois de mudar código Java, `docker compose -f infrastructure/docker-compose.yml up -d --build backend worker`.
*   Logs: `docker compose -f infrastructure/docker-compose.yml logs -f worker`.
*   Flyway recusando subir (checksum mismatch): os dados locais são mock, recrie com `docker compose -f infrastructure/docker-compose.yml down -v`, suba de novo e rode o seed.

### Scraper (execução única)
```bash
docker compose -f infrastructure/docker-compose.yml run --rm --build scraper                          # coleta e publica no Redis Stream
docker compose -f infrastructure/docker-compose.yml run --rm -e DRY_RUN=true scraper                  # simulação, não publica nada
docker compose -f infrastructure/docker-compose.yml run --rm scraper dist/checker/index.js            # verificador de status
```
Para testes rápidos, ajuste `"maxItems"` em `apps/scraper/input.json` (montado no container).

### Rodar um app fora do Docker (IDE / debug)
Os `.env` apontam para os hosts do compose (`postgres`, `redis`, `backend`). Para rodar um app direto na máquina, pare o container dele (`docker compose -f infrastructure/docker-compose.yml stop backend`) e troque o host por `localhost` na run configuration, ex.: `SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/girorapido_db?user=postgres&password=postgres`. O `npm run dev` do frontend fora do Docker já usa `http://localhost:8080` por padrão.

### Verificando o fluxo de ingestão
```bash
# Mensagens acumuladas na fila
docker compose -f infrastructure/docker-compose.yml exec redis redis-cli XLEN girorapido:events

# Últimos anúncios persistidos
docker compose -f infrastructure/docker-compose.yml exec postgres psql -U postgres -d girorapido_db \
  -c "SELECT external_id, portal, normalized_model, price, first_seen_at FROM listings ORDER BY first_seen_at DESC LIMIT 5;"
```
