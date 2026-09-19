#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — Seed Opcional de Demonstração (Somente se solicitado explicitamente)
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"
SEED_SQL="$ROOT_DIR/apps/backend/scripts/seed.sql"

# Cores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

echo -e "${BOLD}${YELLOW}============================================================${NC}"
echo -e "${BOLD} ⚠️  GiroRápido — Seed Opcional de Teste / Demonstração${NC}"
echo -e "${BOLD}${YELLOW}============================================================${NC}"

if [ ! -f "$SEED_SQL" ]; then
    echo -e "${RED}ERRO: Arquivo de seed não encontrado em $SEED_SQL${NC}"
    exit 1
fi

PG_RUNNING=$(docker ps -q --filter "name=girorapido-postgres" --filter "status=running")
if [ -z "$PG_RUNNING" ]; then
    echo -e "${RED}ERRO: O container 'girorapido-postgres' precisa estar ativo.${NC}"
    exit 1
fi

PG_USER="postgres"
PG_DB="girorapido_db"
if [ -f "$ENV_FILE" ]; then
    PG_USER=$(grep -E '^POSTGRES_USER=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || echo "postgres")
    PG_DB=$(grep -E '^POSTGRES_DB=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || echo "girorapido_db")
    PG_USER="${PG_USER:-postgres}"
    PG_DB="${PG_DB:-girorapido_db}"
fi

echo -e "${YELLOW}ATENÇÃO: Este script insere registros fictícios de teste no banco de dados.${NC}"
echo "Em um servidor de produção com dados reais raspados, isso geralmente NÃO é necessário."
echo ""
read -p "Deseja realmente carregar os dados de demonstração no banco? (s/N): " CONFIRM

if [[ "$CONFIRM" =~ ^[sS]$ ]]; then
    echo "Carregando seed.sql no PostgreSQL..."
    docker exec -i girorapido-postgres psql -U "$PG_USER" -d "$PG_DB" < "$SEED_SQL"
    echo -e "${GREEN}${BOLD}✅ Dados de demonstração inseridos com sucesso!${NC}"
else
    echo "Operação cancelada. Nenhum dado foi alterado."
fi
