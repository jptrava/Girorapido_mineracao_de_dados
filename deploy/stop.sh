#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — Parada de Serviços em Produção
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/infrastructure/docker-compose.prod.yml"
ENV_FILE="$ROOT_DIR/.env"

# Cores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

echo -e "${BOLD}${BLUE}============================================================${NC}"
echo -e "${BOLD} 🛑 GiroRápido — Parada de Serviços${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

TARGET="${1:-all}"

if [ "$TARGET" = "all" ]; then
    echo -e "${YELLOW}Parando todos os serviços do GiroRápido...${NC}"
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" stop
    echo -e "${GREEN}✅ Todos os serviços foram pausados/parados com sucesso.${NC}"
    echo "Para reiniciar: execute ./deploy/menu.sh ou os scripts individuais."
    echo "Para destruir volumes de dados (CUIDADO): docker compose -f infrastructure/docker-compose.prod.yml down -v"
else
    echo -e "${YELLOW}Parando serviço específico: $TARGET...${NC}"
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" stop "$TARGET"
    echo -e "${GREEN}✅ Serviço '$TARGET' parado.${NC}"
fi
