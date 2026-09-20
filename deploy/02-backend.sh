#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 02: Inicialização do Backend REST API (Java 21 + Spring Boot)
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
echo -e "${BOLD} ☕ [Passo 2/4] Subindo Backend API (Spring Boot + Flyway)${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}ERRO: Arquivo .env não encontrado na raiz ($ENV_FILE).${NC}"
    exit 1
fi

# Verifica se PostgreSQL está saudável antes de subir a API
PG_STATUS=$(docker inspect --format='{{json .State.Health.Status}}' "girorapido-postgres" 2>/dev/null || echo "not_running")
if [ "$PG_STATUS" != "\"healthy\"" ]; then
    echo -e "${YELLOW}Aviso: PostgreSQL não está saudável ou não foi iniciado.${NC}"
    echo "Iniciando infraestrutura primeiro..."
    "$SCRIPT_DIR/01-infra.sh"
fi

API_PORT=$(grep -E '^API_PORT=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)
API_PORT="${API_PORT:-8080}"

echo "Construindo (se necessário) e iniciando container 'girorapido-api'..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build api

echo ""
echo "Aguardando Backend API inicializar e aplicar migrations do Flyway..."
max_retries=45
count=0

echo -n "  Verificando saúde da API em http://localhost:${API_PORT}..."
while [ $count -lt $max_retries ]; do
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${API_PORT}/auth/health" 2>/dev/null || echo "000")
    if [ "$HTTP_CODE" != "200" ]; then
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${API_PORT}/actuator/health/liveness" 2>/dev/null || echo "000")
    fi
    if [ "$HTTP_CODE" != "200" ]; then
        HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" "http://localhost:${API_PORT}/v3/api-docs" 2>/dev/null || echo "000")
    fi
    
    if [ "$HTTP_CODE" = "200" ]; then
        echo -e " [${GREEN}OK - HTTP 200${NC}]"
        break
    fi
    
    sleep 2
    count=$((count + 1))
    echo -n "."
done

if [ "$HTTP_CODE" != "200" ]; then
    echo -e " [${RED}TIMEOUT${NC}]"
    echo -e "${RED}A API não respondeu com HTTP 200 após 90 segundos.${NC}"
    echo "Logs recentes do container girorapido-api:"
    docker logs --tail 40 "girorapido-api"
    exit 1
fi

echo ""
echo "Últimas mensagens do Flyway / Inicialização:"
docker logs "girorapido-api" 2>&1 | grep -E "(Flyway|Started GiroBackendApplication|Database)" | tail -n 5 || true

echo ""
echo -e "${GREEN}${BOLD}✅ Backend API ativo e respondendo!${NC}"
echo "  • Endpoint REST: http://localhost:${API_PORT}"
echo "  • Swagger UI:    http://localhost:${API_PORT}/swagger-ui.html"
echo "  • Actuator Liveness: http://localhost:${API_PORT}/actuator/health/liveness"
echo ""
echo "Próximo passo recomendado: ./deploy/03-worker.sh"
