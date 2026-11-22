# Processo de desenvolvimento, release e deploy

Como uma mudança chega do seu computador até produção. Vale para pessoas e para agentes (Claude Code).
Staging: `docs/STAGING.md`. Infra da VPS: `infrastructure/` (scripts, compose, cron).

## Branches

| Branch | O que é |
|---|---|
| `master` | Código liberado para produção. Só recebe merge vindo da `develop`. (O branch de produção é `master`, não `main`.) |
| `develop` | Integração: features já revisadas, aguardando release. |
| `feat/...`, `fix/...`, `ci/...`, `docs/...` | Uma branch por mudança, sempre criada a partir da `develop`. |

## Visão geral

```text
feat/x ──PR──> develop ──PR──> master ──Release──> staging (automático) ──> [você confere] ──> produção (manual)
         CI              CI            4 imagens                                     Actions → Deploy produção
```

| Etapa | Quem dispara | O que acontece | Workflow |
|---|---|---|---|
| 1. Feature → `develop` | você (PR) | CI: testes, tipos, auditoria de dependências, gitleaks e trivy | `ci.yml` |
| 2. `develop` → `master` | `rfmotaa` (PR) | O mesmo CI sobre o candidato a release | `ci.yml` |
| 3. Release | merge na `master` (automático) | Constrói 4 imagens imutáveis (`backend`, `worker`, `frontend`, `scraper`), tag = **SHA de 7 caracteres** do commit, e envia cada uma à VPS por SSH (sem registry) | `release.yml` |
| 4. Staging | automático, depois do Release | Sobe as imagens novas em `https://staging.girorapido.ofrasync.io` | `release.yml` (job `deploy-staging`) |
| 5. Produção | `rfmotaa`, manual | Backup do banco, troca as imagens, espera a saúde; se falhar, volta a tag anterior | `deploy-prd.yml` |

Produção **nunca** sobe sozinha: o merge na `master` só gera as imagens e atualiza o staging.

## Passo a passo: uma feature

```bash
git checkout develop && git pull
git checkout -b feat/nome-curto
# ... implementa ...
```

1. **Implemente a menor mudança que resolve.** Sem refactor fora do escopo.
2. **Verifique localmente** (dentro da pasta do app):

   | App | Comando |
   |---|---|
   | frontend | `npx tsc --noEmit -p . && npm test` |
   | backend | `mvn test` |
   | worker | `./scripts/test.sh` |
   | scraper | `npm run build && npm test` |

   Mudança Java: rebuild do container e teste o endpoint de verdade. Mudança de UI: abra a tela no navegador.
3. **Commits pequenos**, em português, com prefixo: `feat:`, `fix:`, `ci:`, `docs:`, `refactor:`.
4. `git push -u origin feat/nome-curto` e **abra o PR para `develop`**.
5. **Espere o CI ficar verde** (5 jobs: frontend, scraper, backend, worker, security). Corrija o que falhar no próprio PR.
6. **Merge** (qualquer participante do repo) e apague a branch.

## Passo a passo: liberar uma versão

1. **PR `develop` → `master`** (`rfmotaa`). Espere o CI e mergeie.
2. **Acompanhe o Release** (Actions → Release). Os 5 jobs precisam ficar verdes: 4 builds + `deploy-staging`.
   A tag da versão é o SHA de 7 caracteres do commit de merge (aparece no log do job e em `git rev-parse --short master`).
3. **Confira no staging** (`docs/STAGING.md`: URL, contas de teste, o que roda). Teste o que mudou: tela, endpoint, migration.
4. **Deploy em produção** (`rfmotaa`): Actions → **Deploy produção** → *Run workflow* → branch `master`, `tag` = SHA de 7 caracteres.
   O workflow só roda para `rfmotaa` e só a partir da `master`. Ele confere a tag, faz **backup do banco** (disco da VPS + Cloudflare R2, guarda os 2 últimos de cada tipo), sobe `backend`, `worker` e `frontend` e espera a saúde.
5. **Verifique produção** (`https://girorapido.ofrasync.io`). O workflow marca o commit com a tag git `prod`.

### Se der errado

- **Saúde falhou no deploy:** o script volta sozinho as imagens para a tag anterior. O banco **não** é restaurado.
- **Problema descoberto depois:** rode *Deploy produção* de novo com a tag anterior (o `prod.prev` da VPS; o SHA da release anterior). As imagens das últimas releases ficam na VPS.
- **Migration já rodou:** voltar a imagem não desfaz o schema. Por isso toda migration deve ser compatível com o código da versão anterior (ver abaixo). Restaurar backup é decisão humana e perde o que foi gravado depois dele: use `rfmotaa`, não faça por conta própria.

## Scraper, checker e OLX

Não ficam no compose: rodam por **cron** na VPS (`infrastructure/cron/girorapido`, UTC) com `docker run` da imagem `girorapido-scraper:<tag em produção>`, via `/opt/girorapido/bin/run-scraper.sh`. Logs em `/var/log/girorapido/`. Um deploy de produção troca a imagem que o próximo job usa.

## Pode

- Abrir PR para a `develop` (qualquer participante) e rodar o CI quantas vezes precisar.
- Subir dependência de segurança (`npm audit fix`, bump no `pom.xml`) em PR próprio.
- Criar migration nova (`V{n}__*.sql` em `apps/backend/src/main/resources/db/migration/`).
- Testar no staging o que quiser: o banco dele é descartável.

## Não pode

- **Commitar direto na `develop` ou na `master`.** Tudo passa por PR (exceção só se o responsável pedir).
- **Mergear com check vermelho.** O plano do GitHub não permite bloquear: a regra é de convenção, mas vale.
- **`git push --force` em `develop` ou `master`.**
- **Editar uma migration já aplicada.** Mudou o schema: migration nova, e ajuste das entidades JPA no backend **e** no worker.
- **Commitar segredos** (`.env`, chaves, senhas, `VPS-ACCESS.env`). O CI roda gitleaks, mas segredo vazado deve ser rotacionado.
- **Desligar ou contornar o CI**, ou apagar teste que falha sem entender por quê.
- **Deploy, SQL ou restart em produção sem o responsável.** Leitura do banco de produção só com o usuário.
- **Subir para produção sem ter conferido no staging.** Sem backup não há deploy: o próprio script garante.
- **Mexer na VPS à mão** para "adiantar" um deploy (ex.: `docker compose up` direto). O estado (`/opt/girorapido/state`) deixa de bater com o que roda.

## Regras de migration (rollback)

O Flyway só anda para frente. Uma migration deve ser **compatível com a versão anterior do código**: adicione coluna agora, remova só numa release seguinte. Assim, voltar a imagem funciona. Se não for possível, avise no PR: o rollback passa a ser restaurar o backup (decisão do `rfmotaa`).

## Quem decide

| Ação | Quem |
|---|---|
| Abrir PR | Todos |
| Mergear na `develop` | Participantes do repo (hoje sem trava técnica) |
| Mergear na `master` | `rfmotaa` (convenção) |
| Disparar *Deploy produção* | `rfmotaa` (o workflow recusa outros) |

As travas técnicas (branch protection, revisores obrigatórios) exigem plano pago do GitHub e ficam para depois.

## Onde cada coisa fica

| O quê | Onde |
|---|---|
| Workflows | `.github/workflows/{ci,release,deploy-prd}.yml` |
| Compose de produção e staging | `infrastructure/docker-compose.{prod,staging}.yml` |
| Scripts da VPS (deploy, backup, scraper, forced command) | `infrastructure/scripts/` (instalados em `/opt/girorapido/bin`, dono root) |
| Cron e logrotate | `infrastructure/cron/` |
| Estado na VPS | `/opt/girorapido/state/{prod.tag,prod.prev,staging.tag,released.list}` |
| Segredos | `/opt/girorapido/env/*.env` (só na VPS) e *secrets* do GitHub (`VPS_*`) |
