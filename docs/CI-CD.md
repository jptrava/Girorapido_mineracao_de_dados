# CI/CD: do commit à produção

Vale para pessoas e para agentes (Claude Code). Infra da VPS em `infrastructure/` (compose, scripts, cron).

## Fluxo

```text
feat/x ──PR──> develop ──PR──> master ──Release──> staging (automático) ──> conferir ──> produção (manual, rfmotaa)
         CI              CI            4 imagens                                  Actions → Deploy produção
```

| Etapa | Quem dispara | O que acontece | Workflow |
|---|---|---|---|
| Feature → `develop` | você (PR) | CI: tipos, testes, `npm audit`, gitleaks e trivy | `ci.yml` |
| `develop` → `master` | `rfmotaa` (PR) | O mesmo CI sobre o candidato a release | `ci.yml` |
| Release | merge na `master` | 4 imagens imutáveis (`girorapido-{backend,worker,frontend,scraper}:<sha7>`), enviadas à VPS por SSH (sem registry) | `release.yml` |
| Staging | automático após o Release | Sobe as imagens novas em `staging.girorapido.ofrasync.io` | `release.yml` (job `deploy-staging`) |
| Produção | `rfmotaa`, manual | Backup do banco, troca as imagens, espera a saúde; se falhar, volta a tag anterior | `deploy-prd.yml` |

Branches: `master` é produção (não existe `main`), `develop` é integração, uma branch por mudança (`feat/`, `fix/`, `ci/`, `docs/`) criada a partir da `develop`.
Produção **nunca** sobe sozinha: o merge na `master` só gera imagens e atualiza o staging.

## Uma feature

```bash
git checkout develop && git pull && git checkout -b feat/nome-curto
```

1. Implemente a menor mudança que resolve, sem refactor fora do escopo.
2. Verifique localmente, dentro da pasta do app: frontend `npx tsc --noEmit -p . && npm test`; backend `mvn test`; worker `./scripts/test.sh`; scraper `npm run build && npm test`. Mudança Java: rebuild e teste o endpoint. Mudança de UI: abra a tela.
3. Commits pequenos, em português, com prefixo (`feat:`, `fix:`, `ci:`, `docs:`, `refactor:`).
4. `git push -u origin feat/nome-curto` e PR para `develop`. Espere os 5 jobs do CI ficarem verdes; corrija no próprio PR.
5. Merge e apague a branch.

## Liberar uma versão

1. PR `develop` → `master` (`rfmotaa`), CI verde, merge.
2. Actions → **Release**: 5 jobs verdes (4 builds + `deploy-staging`). A tag da versão é o SHA de 7 caracteres do commit de merge (`git rev-parse --short origin/master`).
3. Confira no staging o que mudou (tela, endpoint, migration).
4. **Produção** (`rfmotaa`): Actions → **Deploy produção** → Run workflow, branch `master`, `tag` = o SHA. O workflow só roda para `rfmotaa` e a partir da `master`. Ele faz backup do banco (disco da VPS e Cloudflare R2, guarda os 2 últimos de cada tipo), sobe `backend`, `worker` e `frontend` e espera a saúde. Depois registra o deploy em Environments → `production` (a fonte da verdade é `state/prod.tag` na VPS).
5. Confira `https://girorapido.ofrasync.io`.

**Se der errado:** saúde falhou no deploy → as imagens voltam sozinhas à tag anterior; o banco **não** é restaurado. Problema descoberto depois → rode *Deploy produção* de novo com a tag anterior (as últimas releases ficam na VPS). Migration já aplicada → voltar a imagem não desfaz o schema; restaurar backup é decisão de `rfmotaa` e perde o que foi gravado depois dele.

## Staging

- **URL:** https://staging.girorapido.ofrasync.io
- **Tela:** basicAuth do Traefik. Usuário `staging`, senha `xlElui48DeknmijM`.
- **API** (`/auth`, `/ranking`, `/admin`, `/billing`, swagger, actuator): fora do basicAuth, só com JWT, como em produção. O frontend manda `Authorization: Bearer` e o Traefik leria o mesmo cabeçalho como senha básica (401 em tudo).
- **Dados:** `apps/backend/scripts/seed.sql` (fictício). Nada de produção vai para lá.

| Login | Senha | Papel / plano | Para testar |
|---|---|---|---|
| `admin@girorapido.com` | `rGo0Lzjel59fcN0C` | ADMIN | painel admin, ranking sem assinatura |
| `standard@girorapido.com` | `Ywteku5B8Pc8bIUi` | USER, STANDARD | ranking; Oportunidades dá 403 |
| `ultimate@girorapido.com` | `C6NVS2l6i8eNNNvU` | USER, ULTIMATE | ranking + Oportunidades |

Contas de teste num banco descartável, só em staging (as assinaturas são `source=ADMIN`, sem Stripe). **Não reutilize essas senhas** em nada real; o repo é privado, mas se vazar, troque-as (ver abaixo).

Roda: Postgres próprio (volume `staging_postgres_data`), backend (768 MB, 1 CPU) e frontend. **Não roda** worker, redis nem scraper: os dados são os do seed e as métricas não recalculam. Stripe sem chaves: checkout responde 503.

**Operação (na VPS, root):**

```bash
docker ps --filter name=staging-          # estado
docker logs staging-backend-1 --tail 100
cat /opt/girorapido/state/staging.tag     # tag no ar
GIRO_LOCK=/run/lock/staging-root.lock /opt/girorapido/bin/deploy-staging.sh <sha7> < /opt/girorapido/compose/docker-compose.staging.yml   # redeploy manual
```

- `env/staging.env`: `POSTGRES_PASSWORD` e `STAGING_AUTH` (`staging:<bcrypt de htpasswd -nbB>`). **O valor de `STAGING_AUTH` vai entre aspas simples**: o `$` do hash seria interpolado pelo Compose.
- Recarregar dados: `docker exec -i staging-postgres-1 psql -U postgres -d girorapido_db < apps/backend/scripts/seed.sql`. O seed faz `TRUNCATE` em `users`: recrie as contas depois (hash `htpasswd -nbB -C 10 x '<senha>'` com prefixo `$2y` trocado por `$2a`):

```sql
DELETE FROM users;
INSERT INTO users (id,email,password_hash,role) VALUES
 (gen_random_uuid(),'admin@girorapido.com','<hash>','ADMIN'),
 (gen_random_uuid(),'standard@girorapido.com','<hash>','USER'),
 (gen_random_uuid(),'ultimate@girorapido.com','<hash>','USER');
INSERT INTO subscriptions (id,user_id,status,plan,source,current_period_end)
 SELECT gen_random_uuid(),id,'active',CASE WHEN email LIKE 'ultimate%' THEN 'ULTIMATE' ELSE 'STANDARD' END,'ADMIN',NULL FROM users WHERE role='USER';
```

## Scraper, checker e OLX

Fora do compose: rodam por **cron** (UTC, `infrastructure/cron/girorapido`) com `docker run` da imagem `girorapido-scraper:<tag em produção>`, via `run-scraper.sh`. Logs em `/var/log/girorapido/`. Backup diário do banco às 03:00. Um deploy de produção troca a imagem que o próximo job usa.

## Regras

**Pode:** abrir PR para a `develop` (qualquer participante); rodar o CI quantas vezes precisar; subir dependência de segurança em PR próprio; criar migration nova (`V{n}__*.sql` em `apps/backend/src/main/resources/db/migration/`); fazer o que quiser no staging.

**Não pode:**
- commitar direto na `develop`/`master` nem `git push --force` nelas (exceção só se `rfmotaa` pedir);
- mergear com check vermelho (sem trava técnica no plano gratuito: vale por convenção);
- editar migration já aplicada (migration nova + ajuste das entidades JPA no backend **e** no worker);
- commitar segredos de produção (`.env`, chaves, `VPS-ACCESS.env`);
- desligar o CI ou apagar teste que falha sem entender;
- deploy, SQL, restart ou `docker compose` em produção sem `rfmotaa`; editar `/opt/girorapido` à mão (o estado em `state/` deixa de bater com o que roda);
- subir para produção sem ter conferido o staging.

**Migrations** precisam ser compatíveis com a versão anterior do código (Flyway não tem rollback): adicione coluna agora, remova numa release seguinte.

| Ação | Quem |
|---|---|
| Abrir PR e mergear na `develop` | Todos os participantes (sem trava técnica) |
| Mergear na `master` | `rfmotaa` (convenção) |
| Disparar *Deploy produção* | `rfmotaa` (o workflow recusa outros) |

## Onde fica cada coisa

| O quê | Onde |
|---|---|
| Workflows | `.github/workflows/{ci,release,deploy-prd}.yml` |
| Compose | `infrastructure/docker-compose.{prod,staging}.yml` |
| Scripts da VPS | `infrastructure/scripts/` → instalados em `/opt/girorapido/bin` (dono root) |
| Estado | `/opt/girorapido/state/{prod.tag,prod.prev,staging.tag,released.list}` |
| Segredos de produção | `/opt/girorapido/env/*.env` (só na VPS) e *secrets* `VPS_*` do GitHub |

Mudou compose, script da VPS ou workflow? Está no repo: altere por PR. Script da VPS só vale depois de instalado lá com o responsável.
