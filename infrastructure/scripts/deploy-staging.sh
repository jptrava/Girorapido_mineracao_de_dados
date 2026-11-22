#!/bin/bash
# Deploy do staging por imagem. Uso:  deploy-staging.sh <tag>   (o docker-compose.staging.yml do commit vem pelo stdin)
# Instalado na VPS em /opt/girorapido/bin/deploy-staging.sh (dono root). Chamado pelo entry.sh (`deploy-staging <tag>`).
# Sem backup nem rollback: o banco do staging é descartável. Se a saúde falhar, sai com erro e o job do Release fica vermelho.
set -euo pipefail

TAG="${1:-}"
[[ "$TAG" =~ ^[0-9a-f]{7,40}$ ]] || { echo "tag inválida: '$TAG'" >&2; exit 1; }

BASE="${GIRO_BASE:-/opt/girorapido}"
PROJECT="${GIRO_PROJECT:-staging}"
COMPOSE="$BASE/compose/docker-compose.staging.yml"
TIMEOUT="${GIRO_TIMEOUT:-180}"

log() { echo "[$(date +%T)] $*"; }
dc() { TAG="$TAG" docker compose -p "$PROJECT" --env-file "$BASE/env/staging.env" -f "$1" "${@:2}"; }

mkdir -p "$BASE/compose" "$BASE/state"
exec 9>"${GIRO_LOCK:-/run/lock/girorapido-deploy-staging.lock}"
flock -n 9 || { echo "outro deploy do staging em andamento" >&2; exit 1; }

NOVO="$COMPOSE.novo"
cat >"$NOVO"
trap 'rm -f "$NOVO"' EXIT
[ -s "$NOVO" ] || { echo "compose vazio no stdin" >&2; exit 1; }
for f in staging.env staging-backend.env; do
  [ -r "$BASE/env/$f" ] || { echo "falta $BASE/env/$f" >&2; exit 1; }
done
dc "$NOVO" config -q || { echo "compose inválido" >&2; exit 1; }
for a in backend frontend; do
  docker image inspect "girorapido-$a:$TAG" >/dev/null 2>&1 || { echo "imagem girorapido-$a:$TAG não está na VPS" >&2; exit 1; }
done

mv -f "$NOVO" "$COMPOSE"
log "staging -> $TAG"
dc "$COMPOSE" up -d

log "aguardando saúde (até ${TIMEOUT}s)"
i=0
while [ $i -lt "$TIMEOUT" ]; do
  ok=1
  for a in backend frontend; do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$PROJECT-$a-1" 2>/dev/null)" = healthy ] || ok=0
  done
  if [ $ok = 1 ]; then printf '%s\n' "$TAG" >"$BASE/state/staging.tag"; log "staging OK: $TAG"; exit 0; fi
  sleep 5; i=$((i + 5))
done
log "FALHOU: saúde não ficou ok em ${TIMEOUT}s"
docker ps -a --filter "name=$PROJECT-" --format '  {{.Names}}  {{.Status}}' >&2
exit 1
