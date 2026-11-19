# Processo de novas features

Como uma mudança chega do seu computador até produção. Vale para pessoas e para agentes (Claude Code).

## Branches

| Branch | O que é |
|---|---|
| `master` | Código liberado para produção. Só recebe merge vindo da `develop`. |
| `develop` | Integração: features já revisadas, aguardando release. |
| `feat/...`, `fix/...`, `ci/...`, `docs/...` | Uma branch por mudança, sempre criada a partir da `develop`. |

> O branch de produção se chama `master` (não `main`).

## Fluxo

```text
feat/x ──PR──> develop ──PR──> master ──> imagens versionadas ──> staging ──(aprovação humana)──> produção
         CI                CI
```

1. **Feature → develop.** PR obrigatório. O CI roda lint/tipos, testes e checagens de segurança.
2. **develop → master.** PR obrigatório, também com CI. É o "candidato a release".
3. **Release (em implantação).** O merge na `master` gera as imagens Docker imutáveis, com tag pelo SHA do commit, e as publica no GHCR.
4. **Staging (em implantação).** As imagens recém-geradas sobem sozinhas no staging (mesma VPS, acesso só dos devs) para conferir.
5. **Produção (em implantação).** Deploy manual (`workflow_dispatch`) por quem decide o release, depois de verificar o staging. Antes de subir, o script faz backup do banco; se o healthcheck falhar, volta para a versão anterior.

Situação atual: os passos 1 e 2 já existem (`.github/workflows/ci.yml`). Os passos 3 a 5 ainda não: o deploy de produção continua sendo `git pull` + `docker compose up -d --build` na VPS, até o fluxo novo ser implantado. Este documento será atualizado a cada etapa concluída.

## Passo a passo para uma feature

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
5. **Espere o CI ficar verde.** Corrija o que falhar no próprio PR.
6. **Revisão e merge** por quem tem permissão (ver abaixo). Depois apague a branch.
7. Para liberar: PR `develop` → `master`, com o mesmo cuidado.

## Pode

- Abrir PR para a `develop`, qualquer participante do repo.
- Rodar o CI quantas vezes precisar (novo push no PR).
- Subir dependência de segurança (`npm audit fix`, bump de versão no `pom.xml`) em PR próprio.
- Criar migration nova (`V{n}__*.sql` em `apps/backend/src/main/resources/db/migration/`).

## Não pode

- **Commitar direto na `develop` ou na `master`.** Tudo passa por PR. (Exceção só quando o responsável pelo repo pedir explicitamente, por exemplo, documentação.)
- **Mergear com check vermelho.** O plano do GitHub não permite bloquear, então a regra é de convenção: vale igual.
- **`git push --force` em `develop` ou `master`.**
- **Editar uma migration já aplicada.** Mudou o schema: migration nova, e ajuste das entidades JPA no backend e no worker.
- **Commitar segredos** (`.env`, chaves, senhas, `VPS-ACCESS.env`). O CI roda `gitleaks`, mas a chave que vazou já vazou: se acontecer, rotacione.
- **Desligar ou contornar o CI** para "passar", ou apagar teste que falha sem entender por quê.
- **Rodar SQL ou deploy em produção sem o responsável.** Leitura do banco de produção só com o usuário.
- **Subir para produção sem backup do banco** nem sem ter conferido no staging.

## Regras de migration (rollback)

O Flyway só anda para frente: voltar a imagem não desfaz o schema. Por isso, uma migration deve ser **compatível com a versão anterior do código** (adicione coluna agora, remova só numa release seguinte). Se isso não for possível, avise no PR: o rollback passa a ser restaurar o backup.

## Quem decide

| Ação | Quem |
|---|---|
| Abrir PR | Todos |
| Mergear na `develop` | Participantes do repo (hoje sem trava técnica) |
| Mergear na `master` | `rfmotaa` (convenção) |
| Aprovar deploy em produção | `rfmotaa` |

As travas técnicas (branch protection, revisores obrigatórios) exigem plano pago do GitHub e ficam para depois.

## Pendências conhecidas

- O `ci.yml` filtra PRs para `develop` e `main`. O branch de produção é `master`, então PRs para ele **não disparam o CI** até corrigir o filtro.
- Steps 3 a 5 do fluxo (imagens, staging, deploy de produção com backup) em implantação.
