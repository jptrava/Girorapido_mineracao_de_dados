#!/bin/bash
# Roda um job do scraper pela imagem da versão em produção (state/prod.tag). Chamado pelo cron.
# Uso: run-scraper.sh scraper|checker|olx-busca|olx-verifica|enricher [argumentos do job...]
# Instalado na VPS em /opt/girorapido/bin/run-scraper.sh (dono root).
# Usa `docker run` direto (e não o compose) para não depender do ciclo de deploy do compose.
set -euo pipefail

JOB="${1:-}"
shift || true
case "$JOB" in
  scraper) CMD=dist/main.js ;;
  checker) CMD=dist/checker/index.js ;;
  olx-busca) CMD=dist/olx/busca.js ;;
  olx-verifica) CMD=dist/olx/verifica.js ;;
  enricher) CMD=dist/enricher/index.js ;;
  *) echo "uso: run-scraper.sh scraper|checker|olx-busca|olx-verifica|enricher [args]" >&2; exit 1 ;;
esac

BASE="${GIRO_BASE:-/opt/girorapido}"
TAG="$(cat "$BASE/state/prod.tag")"
log() { echo "[$(date '+%F %T')] $*"; }

# Um job por vez: se o anterior ainda roda, pula (o scraper semanal pode passar de um dia).
exec 9>"${GIRO_LOCK_DIR:-/run/lock}/girorapido-$JOB.lock"
flock -n 9 || { log "$JOB já está rodando; execução ignorada"; exit 0; }

log "$JOB iniciando (imagem girorapido-scraper:$TAG)"
# O container roda como o usuário 'giro'; garante escrita no estado (seen-ids.json, checkpoint).
chmod -R a+rwX "$BASE/data/scraper"
docker rm -f "girorapido-$JOB" >/dev/null 2>&1 || true

# input.json de produção (ex.: detailConcurrency/detailDelayMs mais brandos que o padrão do repo) vem do host.
# -e DRY_RUN repassa a variável só se ela existir no ambiente de quem chamou.
docker run --rm --name "girorapido-$JOB" \
  --network infrastructure_giro-internal \
  --env-file "$BASE/env/scraper.env" -e DRY_RUN \
  -v "$BASE/data/scraper:/app/data" \
  -v "$BASE/config/scraper-input.json:/app/input.json:ro" \
  "girorapido-scraper:$TAG" "$CMD" "$@"
log "$JOB terminou"
