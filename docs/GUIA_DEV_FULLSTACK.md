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
        PG --> MEDIATOR["Mediator (Queries / Giro Engine)"]
        MEDIATOR --> API_REST["Web API REST"]
        API_REST --> UI["Frontend React / Vite"]
    end
```

### Arquivos-Chave do Projeto para você estudar:
1. **Infraestrutura e Banco:**
   * Docker Compose: [`docker-compose.yml`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/docker-compose.yml)
   * Injeção de Dependências (Infra): [`GiroRapido.Infrastructure/DependencyInjection.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Infrastructure/DependencyInjection.cs)
   * DbContext e Mapeamentos: [`GiroRapido.Infrastructure/Persistence/GiroDbContext.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Infrastructure/Persistence/GiroDbContext.cs)
2. **API & Endpoints:**
   * Configuração da API: [`GiroRapido.Api/Program.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Api/Program.cs)
   * Controller de Ingestão: [`GiroRapido.Api/Controllers/IngestionController.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Api/Controllers/IngestionController.cs)
   * Controller da BuyList: [`GiroRapido.Api/Controllers/BuyListController.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Api/Controllers/BuyListController.cs)
3. **Serviços de Background & Mensageria:**
   * Workers em Segundo Plano: [`GiroRapido.Infrastructure/BackgroundServices`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Infrastructure/BackgroundServices)
4. **Frontend (React / TypeScript / Vite):**
   * Ponto de Entrada: [`frontend/src/App.tsx`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/frontend/src/App.tsx)
   * Cliente HTTP (Axios): [`frontend/src/services/api.ts`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/frontend/src/services/api.ts)
   * Tela Principal: [`frontend/src/pages/Dashboard.tsx`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/frontend/src/pages/Dashboard.tsx)

---

## 🛠️ 2. Como Rodar a Stack Completa Localmente

### Passo 1: Subir os Contêineres de Infra
```bash
docker compose up -d
```
* Sobe PostgreSQL 16 (porta `5432`) e Redis 7 (porta `6379`).

### Passo 2: Executar as Migrations e Iniciar a API Backend
```bash
cd GiroRapido
dotnet ef database update --project GiroRapido.Infrastructure --startup-project GiroRapido.Api
dotnet run --project GiroRapido.Api
```

### Passo 3: Iniciar o Frontend
Em outro terminal:
```bash
cd frontend
npm install
npm run dev
```

---

## 📋 3. Backlog de Tarefas Práticas (Tasks para Execução)

### 📌 Card FULLSTACK-01: Teste e Validação do Fluxo End-to-End de Ingestão
* **Objetivo:** Garantir que o ciclo completo de ingestão e processamento funciona sem perda de pacotes ou exceções.
* **Tarefas:**
  1. Enviar um payload de teste via `POST /api/v1/ingest/listings` (usar Postman, Insomnia ou curl) com o cabeçalho `X-Api-Key: giro_secret_key_n8n_2026`.
  2. Monitorar o Redis Stream (`XRANGE` ou via CLI) para verificar se o evento foi enfileirado com sucesso.
  3. Verificar se o Worker em segundo plano consumiu a mensagem, executou a normalização e gravou na tabela `DealerListings` do PostgreSQL.
  4. Testar a atualização de anúncio (quando o mesmo `PortalListingId` é enviado novamente com alteração de preço).
* **Critério de Aceite:** O fluxo de ingestão rodar de ponta a ponta em menos de 100ms no buffer e processar no background de forma idempotente.

---

### 📌 Card FULLSTACK-02: Auditoria de Segurança, CORS e Variáveis de Ambiente
* **Objetivo:** Blindar a aplicação para ambiente de produção.
* **Tarefas:**
  1. Revisar as políticas de CORS no `Program.cs` para permitir a origem do frontend em produção de forma restrita e configurável via `appsettings.json` ou variáveis de ambiente.
  2. Externalizar segredos (`ApiKeySettings:SecretKey`, Connection Strings) utilizando variáveis de ambiente padrão (.NET Environment Variables).
  3. No frontend, configurar `.env.production` e `.env.development` com `VITE_API_URL` e `VITE_API_KEY`.
* **Critério de Aceite:** Nenhuma credencial ou chave sensível hardcoded no código fonte e CORS devidamente restringido.

---

### 📌 Card FULLSTACK-03: Criação dos Dockerfiles & Preparação para Deploy
* **Objetivo:** Conteinerizar a aplicação completa e viabilizar deploy automatizado.
* **Tarefas:**
  1. Criar `Dockerfile` multi-stage para o Backend (`.NET 9 SDK` $\rightarrow$ `.NET 9 Runtime Alpine`).
  2. Criar `Dockerfile` para o Frontend (`Node build` $\rightarrow$ `Nginx Alpine` servindo os estáticos com proxy/SPA routing).
  3. Atualizar o `docker-compose.yml` (ou criar `docker-compose.prod.yml`) para permitir subir a stack completa (Postgres + Redis + API + Frontend) com um único comando: `docker compose -f docker-compose.prod.yml up -d`.
* **Critério de Aceite:** A aplicação subir integralmente via Docker em uma VPS limpa, com frontend acessando a API e o banco comunicando sem intervenção manual.

---

### 📌 Card FULLSTACK-04: Health Checks & Resiliência a Quedas
* **Objetivo:** Adicionar monitoramento básico para a infraestrutura.
* **Tarefas:**
  1. Adicionar endpoint `/health` na API .NET checando o status da conexão com PostgreSQL e Redis (`AspNetCore.HealthChecks`).
  2. Adicionar política de retry e circuit breaker na conexão com o Redis.
* **Critério de Aceite:** Requisição em `GET /health` respondendo `200 OK` com status do banco e cache.
