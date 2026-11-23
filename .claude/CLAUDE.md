# Giro Rápido

SaaS B2B para lojistas de seminovos: coleta anúncios (OLX, Webmotors), calcula giro de pátio por modelo/UF e mostra o ranking num dashboard.

Contexto de produto e decisões de arquitetura: `docs/ARQUITETURA_E_REPOSITORIO.md`. A árvore de pastas daquele doc está desatualizada — confie na seção abaixo e no código.

## Stack e fluxo real

```text
apps/scraper (Node 20 + TS)  --XADD-->  Redis Stream  -->  apps/worker (Java 21, Spring Boot)  -->  PostgreSQL 16
                                                                                                        |
apps/frontend (React 19 + Vite)  <--REST JSON--  apps/backend (Java 21, Spring Boot)  <-- leitura -------+
```

- **scraper**: publica direto no Redis Stream (não passa pela API), no envelope v1 (`docs/dados.md`, 2.4). O `checker` (`src/checker`) só lê o Postgres e publica `listing.alive` / `listing.removed` no stream.
- **worker**: único escritor de `listings`. Pacotes por feature: `ingestion/` (consumer com ack + XDEL, DLQ `<stream>:dlq`, `ListingIngestionService` = pipeline fixo, `provider/` = um `ProviderAdapter` por portal), `catalog/` (catálogo aberto + fuzzy), `metrics/` (`GiroEngineJob`: um SQL que reconstrói `model_market_metrics` 2 min após subir e a cada 30 min), `maintenance/` (`GhostDetectionJob`). Novo portal = novo adapter.
- **backend**: lê `listings`/`model_market_metrics` e escreve só `users` (cadastro/login JWT). Pacotes por feature: `api/{auth,ranking}/{controller,service,repository,entity,dto}`. Arquitetura achatada: controller → service → repository. Sem Mediator/CQRS/camadas extras. Assinatura Stripe em `api/billing` (`/billing/checkout`, `/billing/webhook`, `/billing/portal`): a conta só é criada pelo webhook, depois do pagamento (cadastro pendente em `pending_signups`); não existe `/auth/register`. `/ranking/**` exige JWT **e** assinatura ativa (402 sem ela; ADMIN passa). Chaves em `STRIPE_*` (`apps/backend/.env.example`). Contrato da API em `docs/dados.md`, seção 4.3 (`/ranking`, `/ranking/overview`, `/ranking/details`, `/ranking/cities`, `/ranking/brands`, filtros comuns em `RankingFilters`).
- **frontend**: `src/pages/Dashboard.tsx` é a tela principal; login e cadastro são a mesma `AuthPage` (swap); chamadas HTTP só em `src/services/api.ts`; estilos globais em `src/index.css` (tokens CSS no `:root`).
- **particulares (OLX)**: oportunidades de compra. Tabelas próprias `private_targets` / `private_listings`: particular **nunca** entra em `listings` nem no giro. Worker: `privatelisting/` (`PrivateTargetsJob`, `PrivateListingService`, `OpportunityPricingJob` com preço FIPE em `privatelisting/fipe/`) e `OlxAdapter` (provider `olx`). Scraper: `src/olx/` (`npm run olx:busca`, `olx:verifica`). Backend: `GET /ranking/opportunities` (`OpportunityService`); frontend: `pages/Oportunidades.tsx`. Sem preço FIPE com casamento certo, o anúncio fica fora da lista (sem fallback). Detalhes em `docs/dados.md`, Parte 6.
- Não existe .NET, MongoDB, `shared/` nem `data-processing/`. Não os reintroduza.

## Banco de dados

- Migrations Flyway **só no backend**: `apps/backend/src/main/resources/db/migration/V{n}__*.sql`. O worker tem Flyway desligado.
- Os dois serviços usam `ddl-auto=validate`: mudou o schema → nova migration (nunca edite uma já aplicada) **e** ajuste as entidades JPA no backend e no worker (são duplicadas, não compartilhadas).
- `model_market_metrics` é o read model do ranking; quem escreve é o worker. O backend nunca recalcula métricas.
- Schema e definições das métricas: `docs/dados.md` (Parte 1). Tabelas: `vehicle_models` (catálogo aberto, cresce com a ingestão), `listings` (UF em `state`, extras do provedor em `attributes` JSONB), `listing_price_history`, `model_market_metrics` (chave modelo + ano + UF + cidade + `period_days`; `city = ''` é a linha da UF inteira).

## Rodando

```bash
docker compose -f infrastructure/docker-compose.yml up -d          # postgres, redis, backend :8080, worker, frontend :5173
docker compose -f infrastructure/docker-compose.yml up -d --build backend   # backend/worker NÃO têm hot-reload: rebuild após mudar Java
./apps/backend/scripts/seed.sh                                     # dados de teste (catálogo, listings, histórico de preço; métricas vêm do worker); login admin@girorapido.com / admin1234
```

- Frontend roda com código montado (hot-reload). Mudou `package.json`? `up -d --build -V frontend`.
- Rota nova no backend precisa ser liberada no proxy do Vite (`apps/frontend/vite.config.ts`) **e** no Nginx de produção (`apps/frontend/nginx.conf`).
- Swagger: http://localhost:8080/swagger-ui.html

## Verificação antes de dizer "pronto"

| App | Comando (dentro da pasta do app) |
|---|---|
| frontend | `npx tsc --noEmit -p . && npm test` |
| backend | `mvn test` |
| worker | `./scripts/test.sh` (contorna GraalVM quebrando Mockito) |
| scraper | `npm run build`; `npm run scrape:dry` para testar sem gravar |

- Mudança Java: rebuild do container e teste o endpoint de verdade (curl/Swagger), não só os testes.
- Mudança de UI: abra http://localhost:5173 no navegador (MCP Playwright) e confira o fluxo, incluindo hover, dropdowns e paginação.

## Regras

- Leia o código envolvido antes de propor algo. Faça a menor mudança que resolve; sem refactor fora do escopo.
- Reaproveite o que já existe (componentes, classes CSS, utilitários) antes de criar novo. Em CSS, só use variáveis que existem no `:root` de `index.css`.
- O dashboard nunca mostra dados inventados: sem fallback/mock quando a API falha.
- Código, comentários, mensagens de log e UI em português.
- Não crie arquivos `.md`, scripts auxiliares ou relatórios sem pedido explícito. Explique no terminal.
- Não commite sem pedido. Mudança com impacto de arquitetura (novo serviço, nova tabela, novo fluxo entre apps): explique a proposta antes de implementar.

## Fluxo de mudanças (CI/CD)

Processo completo, staging e contas de teste em `docs/CI-CD.md`; layout da VPS, cron e operação em `docs/SERVER_SETUP.md`. Resumo obrigatório:

```text
feat/x ──PR──> develop ──PR──> master ──Release──> staging (auto) ──> conferir ──> produção (manual, rfmotaa)
```

- Branches: `master` = produção (não existe `main`), `develop` = integração, uma branch por mudança (`feat/`, `fix/`, `ci/`, `docs/`) criada a partir da `develop`.
- Tudo entra por PR: feature → `develop`, `develop` → `master`. Nunca commite nem dê push direto nelas, nem `--force`, salvo pedido explícito do usuário.
- CI (`.github/workflows/ci.yml`) roda em todo PR: frontend, scraper, backend, worker e security (gitleaks + trivy). Não mergeie com check vermelho; corrija no próprio PR.
- Rode a verificação local da tabela acima antes de abrir o PR. Commits em português com prefixo (`feat:`, `fix:`, `ci:`, `docs:`).
- Migrations são compatíveis com a versão anterior do código (Flyway não tem rollback). Nunca edite uma migration já aplicada.
- **Release** (`release.yml`): merge na `master` gera 4 imagens (`girorapido-{backend,worker,frontend,scraper}:<sha7>`), envia à VPS por SSH (sem registry) e sobe o **staging** sozinho (`staging.girorapido.ofrasync.io`, basicAuth na tela, contas de teste em `docs/CI-CD.md`).
- **Produção** (`deploy-prd.yml`): manual, Actions → Deploy produção, `tag` = SHA de 7 caracteres, só `rfmotaa`. Faz backup do banco antes (VPS + R2) e, se a saúde falhar, volta as imagens para a tag anterior. O banco nunca é restaurado sozinho.
- Não rode deploy, SQL em produção, `docker compose` ou restart na VPS por conta própria, nem edite `/opt/girorapido` à mão. Scripts da VPS vivem em `infrastructure/scripts/` (instalados em `/opt/girorapido/bin`, dono root); scraper/checker/OLX rodam por cron com a imagem da tag em produção (`infrastructure/cron/`).
- Mudou infra (compose, script da VPS, workflow)? Está no repo: altere por PR. Scripts da VPS só valem depois de instalados lá com o responsável.

## Recursos do `.claude/`

- Skills: `spring-boot-conventions`, `giro-score-rules`, `redis-stream-patterns`, `data-processing`.
- Commands: `/new-endpoint`, `/new-job`, `/new-scrapper-source`, `/review`, `/test`, `/architecture`.
