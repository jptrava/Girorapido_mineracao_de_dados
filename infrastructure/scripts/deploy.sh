#!/bin/bash
# Deploy de produção por imagem, com backup antes e rollback de imagens se a saúde falhar.
# Uso:  deploy.sh <tag>     (o docker-compose.prod.yml desse commit vem pelo stdin)
# Instalado na VPS em /opt/girorapido/bin/deploy.sh (dono root: o usuário deploy executa, mas não altera).
# Chamado pelo entry.sh (comando `deploy-prd <tag>`), nunca direto pelo CI.
#
# O rollback só TROCA AS IMAGENS. O banco nunca é restaurado sozinho: restaurar perde os dados gravados
# depois do backup. Se uma migration já rodou, a decisão é humana (backups em $BASE/backups e no R2).
set -euo pipefail

TAG="${1:-}"
[[ "$TAG" =~ ^([0-9a-f]{7,40}|baseline)$ ]] || { echo "tag inválida: '$TAG'" >&2; exit 1; }

BASE="${GIRO_BASE:-/opt/girorapido}"
# NÃO mudar: é o prefixo dos volumes do Postgres/Redis que já existem (infrastructure_postgres_data).
# Outro nome de projeto = volumes vazios novos = banco vazio em produção.
PROJECT="${GIRO_PROJECT:-infrastructure}"
COMPOSE="$BASE/compose/docker-compose.prod.yml"
STATE="$BASE/state"
APPS=(backend worker frontend)   # postgres/redis não são tocados
TIMEOUT="${GIRO_TIMEOUT:-180}"

log() { echo "[$(date +%T)] $*"; }
dc() { local t="$1" f="$2"; shift 2; TAG="$t" docker compose -p "$PROJECT" -f "$f" "$@"; }

mkdir -p "$STATE" "$BASE/compose"
touch "$STATE/released.list"
exec 9>"${GIRO_LOCK:-/run/lock/girorapido-deploy.lock}"
flock -n 9 || { echo "outro deploy em andamento" >&2; exit 1; }

# 1. Compose novo (stdin) e validação antes de mexer em qualquer coisa
NOVO="$COMPOSE.novo"
cat >"$NOVO"
[ -s "$NOVO" ] || { echo "compose vazio no stdin" >&2; exit 1; }
trap 'rm -f "$NOVO"' EXIT
dc "$TAG" "$NOVO" config -q || { echo "compose inválido" >&2; exit 1; }

# 2. Pré-condições: dados, segredos e as 4 imagens da tag
for v in postgres_data redis_data; do
  docker volume inspect "${PROJECT}_$v" >/dev/null 2>&1 || { echo "volume ${PROJECT}_$v não existe: abortando para não subir banco vazio" >&2; exit 1; }
done
for a in backend worker scraper; do
  [ -r "$BASE/env/$a.env" ] || { echo "falta $BASE/env/$a.env" >&2; exit 1; }
done
for a in backend worker frontend scraper; do
  docker image inspect "girorapido-$a:$TAG" >/dev/null 2>&1 || { echo "imagem girorapido-$a:$TAG não está na VPS" >&2; exit 1; }
done

ATUAL="$(cat "$STATE/prod.tag" 2>/dev/null || true)"
log "deploy: ${ATUAL:-nenhuma} -> $TAG"

# 3. Backup (se falhar, set -e aborta: sem backup não há deploy)
log "backup do banco"
"$BASE/bin/backup.sh" deploy

# 4. Saúde: backend e frontend têm HEALTHCHECK; o worker só precisa estar de pé e sem reiniciar
saudavel() {
  local s i=0
  while [ $i -lt "$TIMEOUT" ]; do
    s=ok
    for a in backend frontend; do
      [ "$(docker inspect -f '{{.State.Health.Status}}' "${PROJECT}-$a-1" 2>/dev/null)" = healthy ] || s=esperando
    done
    if [ "$s" = ok ]; then
      sleep 5
      [ "$(docker inspect -f '{{.State.Running}} {{.RestartCount}}' "${PROJECT}-worker-1" 2>/dev/null)" = "true 0" ] && return 0
    fi
    sleep 5; i=$((i + 5))
  done
  return 1
}

subir() { # $1 = tag, $2 = arquivo de compose
  dc "$1" "$2" up -d --no-deps "${APPS[@]}"
}

cp -f "$COMPOSE" "$COMPOSE.anterior" 2>/dev/null || true
mv -f "$NOVO" "$COMPOSE"
subir "$TAG" "$COMPOSE"
log "aguardando saúde (até ${TIMEOUT}s)"

if saudavel; then
  # prev só muda quando a tag muda: redeploy da mesma tag não pode apagar o alvo de rollback.
  if [ -n "$ATUAL" ] && [ "$ATUAL" != "$TAG" ]; then printf '%s\n' "$ATUAL" >"$STATE/prod.prev"; fi
  printf '%s\n' "$TAG" >"$STATE/prod.tag"
  log "deploy OK: $TAG"
  # Limpa imagens girorapido-* que não sejam: tag de estado (atual/anterior) nem uma das 3 últimas liberadas
  # (released.list, escrita pelo `load`). Sem isso, uma release enviada e ainda não publicada seria apagada.
  # Se não der para calcular o que manter, NÃO limpa (lista vazia apagaria até o alvo de rollback).
  if MANTER="$( { cat "$STATE"/*.tag "$STATE"/*.prev 2>/dev/null || true; awk '!v[$0]++' "$STATE/released.list" | tail -n 3; } | sort -u)" && [ -n "$MANTER" ]; then
    docker images --format '{{.Repository}}:{{.Tag}}' | grep '^girorapido-' | while read -r img; do
      if ! echo "$MANTER" | grep -qx "${img##*:}"; then docker rmi "$img" >/dev/null 2>&1 || true; fi
    done
  else
    log "aviso: não foi possível calcular as tags a manter; limpeza de imagens pulada"
  fi
  exit 0
fi

# 5. Falhou: volta as imagens para a tag anterior (o banco NÃO é restaurado)
log "FALHOU: saúde não ficou ok em ${TIMEOUT}s"
docker ps -a --filter "name=$PROJECT-" --format '  {{.Names}}  {{.Status}}' >&2
if [ -n "$ATUAL" ] && [ "$ATUAL" != "$TAG" ]; then
  log "rollback de imagens para $ATUAL"
  [ -f "$COMPOSE.anterior" ] && mv -f "$COMPOSE.anterior" "$COMPOSE"
  subir "$ATUAL" "$COMPOSE"
  saudavel && log "rollback OK: rodando $ATUAL" || log "ROLLBACK TAMBÉM FALHOU: intervenção manual"
else
  log "não há tag anterior para voltar"
fi
log "banco NÃO foi restaurado. Último backup: $(ls -1t "$BASE"/backups/deploy-*.sql.gz | head -1)"
exit 1
