#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 05: Execução do Scraper Webmotors (Rotina Sob Demanda)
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
echo -e "${BOLD} 🚗 [Rotina] Disparando Scraper de Anúncios (Webmotors)${NC}"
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

# Verifica se Redis está saudável
REDIS_STATUS=$(docker inspect --format='{{json .State.Health.Status}}' "girorapido-redis" 2>/dev/null || echo "not_running")
if [ "$REDIS_STATUS" != "\"healthy\"" ]; then
    echo -e "${YELLOW}Aviso: Redis não está rodando. Iniciando infraestrutura primeiro...${NC}"
    "$SCRIPT_DIR/01-infra.sh"
fi

STREAM_KEY=$(grep -E '^REDIS_STREAM_KEY=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)
STREAM_KEY="${STREAM_KEY:-girorapido:events}"

if [ "$DRY_RUN" = true ]; then
    echo -e "${YELLOW}Modo: SIMULAÇÃO (DRY_RUN=true) — nenhuma mensagem será enviada ao Redis.${NC}"
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" run --rm $BUILD_FLAG -e DRY_RUN=true scraper
else
    echo "Modo: REAL — anúncios coletados serão publicados no stream '$STREAM_KEY'..."
    docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" run --rm $BUILD_FLAG scraper
fi

echo ""
echo -e "${GREEN}${BOLD}✅ Execução do Scraper concluída!${NC}"

# Mostra total acumulado no stream
if [ "$DRY_RUN" = false ]; then
    TOTAL_STREAM=$(docker exec girorapido-redis redis-cli XLEN "$STREAM_KEY" 2>/dev/null || echo "N/A")
    echo "  • Mensagens na fila do Redis ('$STREAM_KEY'): $TOTAL_STREAM"
fi
