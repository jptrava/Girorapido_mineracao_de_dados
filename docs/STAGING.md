# Staging

Ambiente de conferência que sobe sozinho a cada merge na `master`, antes do deploy manual de produção.
Mesma VPS da produção, acesso só dos devs.

- **URL:** https://staging.girorapido.ofrasync.io
- **Proteção:** basicAuth do Traefik (usuário `staging`). A senha **não fica no repo**: peça a `rfmotaa`
  (fica no hash de `/opt/girorapido/env/staging.env`, na VPS).

## Contas de teste

Senha das três: `Staging@2026`. São dados de teste num banco descartável, atrás do basicAuth.

| E-mail | Papel | Assinatura | Para testar |
|---|---|---|---|
| `admin@girorapido.com` | ADMIN | não precisa (admin passa) | painel admin, `/ranking/**` sem assinatura |
| `standard@girorapido.com` | USER | `STANDARD`, ativa | ranking sem a aba Oportunidades |
| `ultimate@girorapido.com` | USER | `ULTIMATE`, ativa | ranking + Oportunidades |

As assinaturas são do tipo `ADMIN` (liberadas pelo painel, sem Stripe e sem prazo). Elas existem no banco
do staging, que persiste entre deploys (volume `staging_postgres_data`).

## O que roda

| Serviço | Observação |
|---|---|
| `postgres` | Próprio do staging, vazio. O Flyway cria o schema na subida do backend. |
| `backend` | Imagem `girorapido-backend:<sha>`, limite de 768 MB e 1 CPU. |
| `frontend` | Imagem `girorapido-frontend:<sha>`, atrás do Traefik. |

**Não roda:** worker, redis e scraper. Logo o staging não coleta nem calcula métricas: o ranking vem vazio.
Serve para validar migrations, API, login e telas. Stripe sem chaves: o checkout responde 503.

## Como sobe

1. PR `develop` → `master` mergeado.
2. `.github/workflows/release.yml`: 4 imagens (tag = SHA de 7 caracteres) vão para a VPS, depois o job
   `deploy-staging` roda `deploy-staging <sha>` por SSH, mandando `infrastructure/docker-compose.staging.yml` pelo stdin.
3. `deploy-staging.sh` valida, sobe o projeto `staging`, espera backend e frontend saudáveis e grava `state/staging.tag`.
   Se a saúde falhar, o job fica vermelho. Não há rollback nem backup (banco descartável) e a produção não é tocada.

Produção continua manual (`deploy-prd.yml`, só `rfmotaa`). Confira o staging antes.

## Operação (na VPS, como root)

```bash
docker ps --filter name=staging-                      # estado
docker logs staging-backend-1 --tail 100              # logs
cat /opt/girorapido/state/staging.tag                 # tag no ar
# redeploy manual da tag atual (o lock do CI é do usuário deploy; como root use outro):
GIRO_LOCK=/run/lock/staging-root.lock /opt/girorapido/bin/deploy-staging.sh <sha> < /opt/girorapido/compose/docker-compose.staging.yml
```

- Zerar o banco: `docker compose -p staging down` e `docker volume rm staging_postgres_data`; no próximo Release o Flyway recria o schema
  (as contas acima somem: recriar com o SQL abaixo).
- `env/staging.env`: `POSTGRES_PASSWORD` e `STAGING_AUTH` (`staging:<hash bcrypt>`, gerado com `htpasswd -nbB`).
  **O valor de `STAGING_AUTH` precisa ficar entre aspas simples**: o hash tem `$` e o Compose o interpolaria, truncando-o.
- `env/staging-backend.env`: conexão com o Postgres do staging, `SPRING_JWT_SECRET` próprio, `FRONTEND_URL` do staging e `STRIPE_*`
  (preencher com chaves **de teste** quando houver).

## Recriar as contas de teste

```sql
-- hash bcrypt de "Staging@2026": gerar com `htpasswd -nbB -C 10 x 'Staging@2026'` (trocar o prefixo $2y por $2a)
INSERT INTO users (id,email,password_hash,role) VALUES
 (gen_random_uuid(),'admin@girorapido.com','<hash>','ADMIN'),
 (gen_random_uuid(),'standard@girorapido.com','<hash>','USER'),
 (gen_random_uuid(),'ultimate@girorapido.com','<hash>','USER');
INSERT INTO subscriptions (id,user_id,status,plan,source,current_period_end)
 SELECT gen_random_uuid(),id,'active',CASE WHEN email LIKE 'ultimate%' THEN 'ULTIMATE' ELSE 'STANDARD' END,'ADMIN',NULL
 FROM users WHERE role='USER';
```

Execute com `docker exec -i staging-postgres-1 psql -U postgres -d girorapido_db`.

## Limites

Dados de produção **não** vão para o staging (têm e-mails e hashes de clientes). Para dados de ranking, carregue o
`apps/backend/scripts/seed.sql` (fictício) — ele faz `TRUNCATE` em `users`, então recrie as contas depois.
