#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 04: Inicialização do Frontend (React 19 + Vite + Nginx)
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
echo -e "${BOLD} 💻 [Passo 4/4] Subindo Frontend (Dashboard React + Nginx)${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}ERRO: Arquivo .env não encontrado na raiz ($ENV_FILE).${NC}"
    exit 1
fi

FRONTEND_PORT=$(grep -E '^FRONTEND_PORT=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)
FRONTEND_PORT="${FRONTEND_PORT:-80}"

echo "Construindo aplicação estática e subindo container 'girorapido-frontend'..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build frontend

echo ""
echo "Verificando resposta do Nginx na porta $FRONTEND_PORT..."
max_retries=15
count=0
ready=false

while [ $count -lt $max_retries ]; do
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${FRONTEND_PORT}" 2>/dev/null || echo "000")
    
    if [ "$HTTP_CODE" = "200" ]; then
        ready=true
        break
    fi
    
    sleep 2
    count=$((count + 1))
    echo -n "."
done
echo ""

if [ "$ready" = true ]; then
    echo -e "${GREEN}${BOLD}✅ Frontend ativo e servindo com sucesso!${NC}"
else
    echo -e "${YELLOW}Aviso: Frontend subiu, mas a resposta na porta $FRONTEND_PORT retornou código HTTP $HTTP_CODE.${NC}"
fi

echo ""
echo -e "${BOLD}🎉 Toda a stack principal de serviços 24/7 está rodando!${NC}"
echo "  • Dashboard Web: http://localhost:${FRONTEND_PORT}"
echo "  • Backend API:   http://localhost:${API_PORT:-8080}"
echo ""
echo "Para executar as rotinas de dados:"
echo "  • Scraper de anúncios:      ./deploy/05-scraper.sh"
echo "  • Verificador de vendidos:  ./deploy/06-checker.sh"
echo "  • Monitorar status/logs:    ./deploy/status.sh"
