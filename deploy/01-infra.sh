#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 01: Inicialização da Infraestrutura (PostgreSQL 16 & Redis 7)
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
echo -e "${BOLD} 🐘 [Passo 1/4] Subindo Infraestrutura: PostgreSQL & Redis${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}ERRO: Arquivo .env não encontrado na raiz ($ENV_FILE).${NC}"
    echo "Execute primeiro: cp infrastructure/.env.example .env e preencha as variáveis."
    exit 1
fi

echo "Iniciando containers 'girorapido-postgres' e 'girorapido-redis'..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d postgres redis

echo ""
echo "Aguardando healthchecks dos serviços ficarem saudáveis..."

wait_for_service() {
    local container_name=$1
    local max_retries=30
    local count=0

    echo -n "  Aguardando $container_name..."
    while [ $count -lt $max_retries ]; do
        local status
        status=$(docker inspect --format='{{json .State.Health.Status}}' "$container_name" 2>/dev/null || echo "starting")
        
        if [ "$status" = "\"healthy\"" ]; then
            echo -e " [${GREEN}SAUDÁVEL${NC}]"
            return 0
        fi
        
        sleep 2
        count=$((count + 1))
        echo -n "."
    done

    echo -e " [${RED}TIMEOUT${NC}]"
    echo -e "${RED}O container $container_name não atingiu estado saudável após 60s.${NC}"
    echo "Logs do container:"
    docker logs --tail 30 "$container_name"
    return 1
}

wait_for_service "girorapido-postgres"
wait_for_service "girorapido-redis"

echo ""
echo -e "${GREEN}${BOLD}✅ Infraestrutura básica ativa e saudável!${NC}"
echo "  • PostgreSQL: Container 'girorapido-postgres' rodando na rede interna."
echo "  • Redis:      Container 'girorapido-redis' rodando na rede interna."
echo ""
echo "Próximo passo recomendado: ./deploy/02-backend.sh"
