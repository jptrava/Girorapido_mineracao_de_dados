# Servidor (VPS): layout, instalação e operação

Deploy e release: `docs/CI-CD.md`. **Ninguém dá `git pull` nem `docker compose up --build` na VPS**: tudo chega por imagem, pelo GitHub Actions.
Este documento descreve como a VPS é montada, para recriá-la ou entender o que existe lá. Traefik e Portainer: `infrastructure/vps/`.

## Layout (`/opt/girorapido`)

| Pasta | Conteúdo | Dono |
|---|---|---|
| `bin/` | `entry.sh` (comando forçado do SSH), `deploy.sh`, `deploy-staging.sh`, `backup.sh`, `run-scraper.sh` (cópias de `infrastructure/scripts/`) | root (o usuário `deploy` executa, não altera) |
| `compose/` | `docker-compose.prod.yml` e `.staging.yml` do último deploy (enviados pelo CI) | deploy |
| `env/` | `backend.env`, `worker.env`, `scraper.env`, `staging.env`, `staging-backend.env` (segredos, só na VPS) | root:deploy, 640 |
| `state/` | `prod.tag`, `prod.prev`, `staging.tag`, `released.list` | deploy |
| `data/scraper/` | `seen-ids.json`, checkpoint e a saída dos jobs do scraper (≈100 MB por execução, sem retenção) | 777 (container roda como `giro`) |
| `config/scraper-input.json` | `input.json` de produção (ex.: `detailConcurrency 3`, `detailDelayMs 500`) | root |
| `backups/` | dumps `daily-*` e `deploy-*` (`.sql.gz`); cópia no Cloudflare R2, guardando os 2 últimos de cada tipo | root:deploy |
| `backup.env` | credenciais do R2 | root |

O projeto Compose de produção se chama **`infrastructure`** (prefixo dos volumes `infrastructure_postgres_data` e `infrastructure_redis_data`). Mudar o nome = banco vazio. O staging usa o projeto `staging`.

## Acesso

- **`deploy`**: usuário do CI. A chave pública no `authorized_keys` tem `restrict,command="/opt/girorapido/bin/entry.sh"`: só executa `ping`, `load` (recebe imagem), `deploy-staging <tag>` e `deploy-prd <tag>`. A chave privada está nos *secrets* `VPS_SSH_KEY` do GitHub (com `VPS_KNOWN_HOSTS`, `VPS_HOST`, `VPS_USER`). Estar no grupo `docker` equivale a root: o limite é o comando forçado, não o usuário.
- **root**: administração manual. Hoje com login por senha habilitado e sem chave instalada (pendente: instalar uma chave e desligar `PasswordAuthentication`, lembrando que `/etc/ssh/sshd_config.d/50-cloud-init.conf` o religa).

## Instalar do zero

1. Docker Engine + Compose v2, `apache2-utils` (`htpasswd`), `rclone`, `flock`. Rede `traefik-net` e o Traefik (`infrastructure/vps/README.md`).
2. Criar `/opt/girorapido/{bin,compose,env,state,data/scraper,config,backups}` e o usuário `deploy` (grupo `docker`) com a chave restrita acima.
3. Instalar os scripts como root: `install -o root -g root -m 755 infrastructure/scripts/*.sh /opt/girorapido/bin/`.
4. Criar os `env/*.env` a partir de `apps/*/.env.example` (JWT forte, senha real do Postgres, chaves Stripe **live** em `backend.env`, `FRONTEND_URL` do domínio). Valores com `$` (hash do `STAGING_AUTH`) vão entre aspas simples.
5. Cron e logrotate: `infrastructure/cron/girorapido` → `/etc/cron.d/girorapido`; `infrastructure/cron/girorapido.logrotate` → `/etc/logrotate.d/girorapido`; `mkdir /var/log/girorapido`.
6. Primeiro deploy: rodar *Release* e depois *Deploy produção* (`docs/CI-CD.md`). Com banco novo, o primeiro `deploy.sh` exige os volumes `infrastructure_*` existentes (evita subir banco vazio por engano).
7. Atualizou um script do repo? Ele só vale depois de reinstalado em `/opt/girorapido/bin` (passo 3).

## Rotinas agendadas (cron, UTC)

Em `/etc/cron.d/girorapido`, com logs em `/var/log/girorapido/` (rotação semanal, 4 semanas):

| Job | Quando | Comando |
|---|---|---|
| backup do banco | diário 03:00 | `backup.sh daily` |
| scraper | domingo 05:00 | `run-scraper.sh scraper` |
| checker | a cada 2 dias, 06:00 | `run-scraper.sh checker` |
| OLX busca | segunda 06:00 | `run-scraper.sh olx-busca` |
| OLX verifica | dias pares, 08:00 | `run-scraper.sh olx-verifica` |

`run-scraper.sh <job> [args]` roda o job pela imagem `girorapido-scraper:<state/prod.tag>`, um de cada vez (se o anterior ainda roda, pula). Jobs: `scraper`, `checker`, `olx-busca`, `olx-verifica`, `enricher`. Manual, como root: `/opt/girorapido/bin/run-scraper.sh checker`; simulação: `DRY_RUN=true /opt/girorapido/bin/run-scraper.sh checker`.

## Operação e diagnóstico (como root)

```bash
docker ps --format '{{.Names}} {{.Image}} {{.Status}}'      # produção (infrastructure-*) e staging (staging-*)
cat /opt/girorapido/state/prod.tag /opt/girorapido/state/prod.prev
docker logs -f infrastructure-backend-1                       # backend; idem worker, frontend
tail -f /var/log/girorapido/checker.log                       # jobs do scraper
curl -s localhost:8080/actuator/health                        # backend (porta só no loopback)
ls -lt /opt/girorapido/backups | head                         # backups
```

Fila do Redis: `docker exec infrastructure-redis-1 redis-cli XLEN girorapido:events` (e `:dlq` para mensagens inválidas).

**Problemas comuns**
- *Deploy falhou na saúde*: as imagens já voltaram sozinhas; veja `docker logs infrastructure-backend-1` e o log do job *Deploy produção*. O banco não é restaurado.
- *Backend não fica `healthy`*: erro de migration ou conexão (`env/backend.env`). Worker e frontend dependem dele.
- *Worker não processa anúncios*: confira `docker logs infrastructure-worker-1`, o Redis (`XLEN`) e a DLQ.
- *`imagem girorapido-X:<tag> não está na VPS`*: a tag não passou pelo Release (ou foi limpa; ficam as de estado e as 3 últimas). Rode o *Release* (workflow_dispatch na master) para reenviar.
- *Job do scraper não roda*: o `run-scraper.sh` pula se o anterior ainda estiver ativo (`flock`); veja o log do job.
- *Restaurar o banco*: decisão de `rfmotaa`. `gunzip -c <dump>.sql.gz | docker exec -i infrastructure-postgres-1 psql -U postgres -d girorapido_db` em banco limpo, com a aplicação parada.
