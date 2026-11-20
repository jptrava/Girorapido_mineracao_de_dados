#!/bin/bash
# Backup do Postgres de produção: dump local + cópia no Cloudflare R2, mantendo os 2 últimos de cada tipo.
# Uso:  backup.sh deploy   (antes de cada deploy em produção)
#       backup.sh daily    (cron diário)
# Instalado na VPS em /opt/girorapido/bin/backup.sh; credenciais em /opt/girorapido/backup.env.
set -euo pipefail

TIPO="${1:-}"
case "$TIPO" in deploy | daily) ;; *) echo "uso: backup.sh deploy|daily" >&2; exit 1 ;; esac

# shellcheck disable=SC1091
. /opt/girorapido/backup.env # R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
PG_CONTAINER="${PG_CONTAINER:-infrastructure-postgres-1}"
DIR=/opt/girorapido/backups
MANTER=2

# NO_CHECK_BUCKET: o token do R2 é restrito ao bucket e não pode criá-lo; sem isso o rclone recebe 403 no upload.
# (O rclone 1.60 da Debian loga um 501 na 1ª tentativa e passa na 2ª: é esperado, o exit code é 0.)
export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
  RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" \
  RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \
  RCLONE_CONFIG_R2_ENDPOINT="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"

mkdir -p "$DIR"
ARQ="$DIR/${TIPO}-$(date +%Y%m%d-%H%M%S).sql.gz"

# Grava em .tmp e só renomeia se o dump estiver íntegro: um dump quebrado nunca vira "o último backup".
trap 'rm -f "$ARQ.tmp"' EXIT
docker exec "$PG_CONTAINER" pg_dump -U postgres -d girorapido_db --no-owner | gzip >"$ARQ.tmp"
gzip -t "$ARQ.tmp"
[ "$(stat -c%s "$ARQ.tmp")" -gt 1024 ] || { echo "dump suspeito de estar vazio" >&2; exit 1; }
mv "$ARQ.tmp" "$ARQ"
echo "dump local: $ARQ ($(du -h "$ARQ" | cut -f1))"

rclone copyto "$ARQ" "R2:${R2_BUCKET}/$(basename "$ARQ")"
echo "enviado ao R2: $(basename "$ARQ")"

# Rotação só depois do envio dar certo, para nunca apagar o último backup bom sem ter outro.
# shellcheck disable=SC2012
ls -1t "$DIR/${TIPO}-"*.sql.gz | tail -n +$((MANTER + 1)) | xargs -r rm -f
rclone lsf "R2:${R2_BUCKET}" --include "${TIPO}-*.sql.gz" | sort -r | tail -n +$((MANTER + 1)) |
  while read -r antigo; do rclone deletefile "R2:${R2_BUCKET}/$antigo" && echo "removido do R2: $antigo"; done
