#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — Status & Diagnóstico dos Serviços em Produção
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"

# Cores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

echo -e "${BOLD}${BLUE}============================================================${NC}"
echo -e "${BOLD} 📊 GiroRápido — Status do Sistema no Servidor${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

# 1. Containers
echo -e "\n${BOLD}1. Status dos Containers:${NC}"
docker ps -a --filter "name=girorapido-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

# 2. Uso de Recursos (CPU e Memória)
echo -e "\n${BOLD}2. Consumo de Memória e CPU:${NC}"
RUNNING=$(docker ps -q --filter "name=girorapido-")
if [ -n "$RUNNING" ]; then
    docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}" $RUNNING
else
    echo "  Nenhum container ativo no momento."
fi

# 3. Métricas do Banco de Dados
echo -e "\n${BOLD}3. Banco de Dados (PostgreSQL):${NC}"
PG_RUNNING=$(docker ps -q --filter "name=girorapido-postgres" --filter "status=running")
if [ -n "$PG_RUNNING" ]; then
    PG_USER="postgres"
    PG_DB="girorapido_db"
    if [ -f "$ENV_FILE" ]; then
        PG_USER=$(grep -E '^POSTGRES_USER=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || echo "postgres")
        PG_DB=$(grep -E '^POSTGRES_DB=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || echo "girorapido_db")
        PG_USER="${PG_USER:-postgres}"
        PG_DB="${PG_DB:-girorapido_db}"
    fi

    docker exec -i girorapido-postgres psql -U "$PG_USER" -d "$PG_DB" -c "
        SELECT 
            (SELECT count(*) FROM listings) AS total_anuncios,
            (SELECT count(*) FROM listings WHERE status = 'ACTIVE') AS anuncios_ativos,
            (SELECT count(*) FROM listings WHERE status = 'SOLD') AS anuncios_vendidos,
            (SELECT count(*) FROM vehicle_models) AS modelos_catalogo;
    " 2>/dev/null || echo "  Aguardando criação das tabelas pelo Backend..."
else
    echo "  Container 'girorapido-postgres' está parado."
fi

# 4. Fila no Redis Stream
echo -e "\n${BOLD}4. Fila Redis Stream (girorapido:events):${NC}"
REDIS_RUNNING=$(docker ps -q --filter "name=girorapido-redis" --filter "status=running")
if [ -n "$REDIS_RUNNING" ]; then
    STREAM_LEN=$(docker exec girorapido-redis redis-cli XLEN girorapido:events 2>/dev/null || echo "0")
    echo "  Mensagens pendentes/no stream: $STREAM_LEN"
else
    echo "  Container 'girorapido-redis' está parado."
fi

echo ""
echo -e "${BOLD}${BLUE}============================================================${NC}"
