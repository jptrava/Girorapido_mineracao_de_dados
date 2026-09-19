#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 06: Execução do Verificador de Status dos Anúncios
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
echo -e "${BOLD} 🔍 [Rotina] Verificador Ativo de Status (Detecção de Vendas)${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}ERRO: Arquivo .env não encontrado na raiz ($ENV_FILE).${NC}"
    exit 1
fi

DRY_RUN=false
BUILD_FLAG=""

for arg in "$@"; do
    case $arg in
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        --build)
            BUILD_FLAG="--build"
            shift
            ;;
    esac
done

# Verifica se PostgreSQL está saudável
PG_STATUS=$(docker inspect --format='{{json .State.Health.Status}}' "girorapido-postgres" 2>/dev/null || echo "not_running")
if [ "$PG_STATUS" != "\"healthy\"" ]; then
    echo -e "${YELLOW}Aviso: PostgreSQL não está rodando. Iniciando infraestrutura primeiro...${NC}"
    "$SCRIPT_DIR/01-infra.sh"
fi

if [ "$DRY_RUN" = true ]; then
    echo -e "${YELLOW}Modo: SIMULAÇÃO (DRY_RUN=true) — nenhuma alteração será salva no PostgreSQL.${NC}"
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" run --rm $BUILD_FLAG -e DRY_RUN=true scraper dist/checker/index.js
else
    echo "Modo: PRODUÇÃO — consultando anúncios ACTIVE e atualizando SOLD no banco..."
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" run --rm $BUILD_FLAG scraper dist/checker/index.js
fi

echo ""
echo -e "${GREEN}${BOLD}✅ Verificação concluída com sucesso!${NC}"

# Exibe métrica do banco se não for dry-run
if [ "$DRY_RUN" = false ]; then
    PG_USER=$(grep -E '^POSTGRES_USER=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || echo "postgres")
    PG_DB=$(grep -E '^POSTGRES_DB=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || echo "girorapido_db")
    PG_USER="${PG_USER:-postgres}"
    PG_DB="${PG_DB:-girorapido_db}"

    echo ""
    echo "Resumo atual no banco PostgreSQL:"
    docker exec -i girorapido-postgres psql -U "$PG_USER" -d "$PG_DB" -c "
        SELECT status, count(*) AS total 
        FROM listings 
        GROUP BY status;" 2>/dev/null || true
fi
