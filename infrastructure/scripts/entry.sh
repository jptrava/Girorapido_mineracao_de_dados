#!/bin/sh
# Único comando que a chave do GitHub Actions pode executar (authorized_keys com command=).
# Instalado na VPS em /opt/girorapido/bin/entry.sh (dono root). O comando pedido pelo cliente chega
# em SSH_ORIGINAL_COMMAND; só o primeiro termo escolhe a ação e o resto é validado por quem a executa.
set -eu
set -f # sem expansão de curingas nos argumentos
set -- ${SSH_ORIGINAL_COMMAND:-}
case "${1:-}" in
  ping) echo ok ;;
  load) flock /run/lock/girorapido-load.lock sh -c "gunzip | docker load" ;; # docker save | gzip pelo stdin; uma imagem por vez
  deploy-prd) exec /opt/girorapido/bin/deploy.sh "${2:-}" ;;                 # compose do commit pelo stdin
  *) echo "comando não permitido: ${1:-vazio}" >&2; exit 1 ;;
esac
