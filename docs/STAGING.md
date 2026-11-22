# Staging

Ambiente de conferência que sobe sozinho a cada merge na `master`, antes do deploy manual de produção.
Mesma VPS da produção; a tela só abre com a senha do basicAuth.

- **URL:** https://staging.girorapido.ofrasync.io
- **Proteção:** a **tela** fica atrás de basicAuth do Traefik (usuário `staging`). A **API** (`/auth`, `/ranking`, `/admin`, `/billing`, swagger, actuator) fica fora
  dele, protegida só pelo JWT, como em produção: o frontend manda `Authorization: Bearer <jwt>` e o Traefik leria o mesmo cabeçalho como senha básica (401 em toda chamada).
  Por isso as senhas das contas são fortes e **não ficam no repo**. A senha do basicAuth e as das contas: peça a `rfmotaa`
  (a do basicAuth fica como hash em `/opt/girorapido/env/staging.env`, na VPS).

## Contas de teste

O banco do staging tem o `apps/backend/scripts/seed.sql` carregado (anúncios, métricas e oportunidades **fictícios**). Contas:

| E-mail | Papel | Assinatura | Para testar |
|---|---|---|---|
| `admin@girorapido.com` | ADMIN | não precisa (admin passa) | painel admin, `/ranking/**` sem assinatura |
| `standard@girorapido.com` | USER | `STANDARD`, ativa | ranking, sem a aba Oportunidades (403) |
| `ultimate@girorapido.com` | USER | `ULTIMATE`, ativa | ranking + Oportunidades |

As assinaturas são do tipo `ADMIN` (liberadas pelo painel, sem Stripe e sem prazo). O banco persiste entre deploys (volume `staging_postgres_data`).

## O que roda

| Serviço | Observação |
|---|---|
| `postgres` | Próprio do staging, vazio. O Flyway cria o schema na subida do backend. |
| `backend` | Imagem `girorapido-backend:<sha>`, limite de 768 MB e 1 CPU. |
| `frontend` | Imagem `girorapido-frontend:<sha>`, atrás do Traefik. |

**Não roda:** worker, redis e scraper. Logo o staging não coleta nem recalcula métricas: os dados são os do seed (estáticos).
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
  (seed e contas somem: recarregar como abaixo).
- `env/staging.env`: `POSTGRES_PASSWORD` e `STAGING_AUTH` (`staging:<hash bcrypt>`, gerado com `htpasswd -nbB`).
  **O valor de `STAGING_AUTH` precisa ficar entre aspas simples**: o hash tem `$` e o Compose o interpolaria, truncando-o.
- `env/staging-backend.env`: conexão com o Postgres do staging, `SPRING_JWT_SECRET` próprio, `FRONTEND_URL` do staging e `STRIPE_*`
  (preencher com chaves **de teste** quando houver).

## Recarregar dados e contas

Dados de produção **não** vão para o staging (têm e-mails e hashes de clientes). Para zerar e recarregar:

```bash
# na VPS, como root: o seed faz TRUNCATE em users, então as contas têm que ser recriadas
docker exec -i staging-postgres-1 psql -U postgres -d girorapido_db < apps/backend/scripts/seed.sql
```

Depois recrie as 3 contas (hash bcrypt gerado com `htpasswd -nbB -C 10 x '<senha>'`, trocando o prefixo `$2y` por `$2a`):

```sql
DELETE FROM users;
INSERT INTO users (id,email,password_hash,role) VALUES
 (gen_random_uuid(),'admin@girorapido.com','<hash>','ADMIN'),
 (gen_random_uuid(),'standard@girorapido.com','<hash>','USER'),
 (gen_random_uuid(),'ultimate@girorapido.com','<hash>','USER');
INSERT INTO subscriptions (id,user_id,status,plan,source,current_period_end)
 SELECT gen_random_uuid(),id,'active',CASE WHEN email LIKE 'ultimate%' THEN 'ULTIMATE' ELSE 'STANDARD' END,'ADMIN',NULL
 FROM users WHERE role='USER';
```

Rode com `docker exec -i staging-postgres-1 psql -U postgres -d girorapido_db`.
