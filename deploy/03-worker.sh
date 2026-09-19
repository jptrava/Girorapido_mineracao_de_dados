#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 03: Inicialização do Worker (Java 21 + Spring Boot + Redis Stream)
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
echo -e "${BOLD} ⚙️ [Passo 3/4] Subindo Worker (Consumer do Redis Stream)${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${RED}ERRO: Arquivo .env não encontrado na raiz ($ENV_FILE).${NC}"
    exit 1
fi

# O worker precisa que o backend já tenha rodado o Flyway
API_RUNNING=$(docker ps --filter "name=girorapido-api" --filter "status=running" -q)
if [ -z "$API_RUNNING" ]; then
    echo -e "${YELLOW}Aviso: Backend API não está em execução.${NC}"
    echo "O Worker depende do schema de banco criado pelas migrations do Backend."
    echo "Iniciando backend primeiro..."
    "$SCRIPT_DIR/02-backend.sh"
fi

echo "Construindo (se necessário) e iniciando container 'girorapido-worker'..."
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d --build worker

echo ""
echo "Aguardando Worker inicializar conexão com PostgreSQL e Redis Stream..."
max_retries=30
count=0
started=false

while [ $count -lt $max_retries ]; do
    LOGS=$(docker logs --tail 50 "girorapido-worker" 2>&1 || true)
    
    if echo "$LOGS" | grep -qE "(Started WorkerApplication|RedisStreamConsumer|consumer group)"; then
        started=true
        break
    fi
    
    sleep 2
    count=$((count + 1))
    echo -n "."
done
echo ""

if [ "$started" = true ]; then
    echo -e "${GREEN}${BOLD}✅ Worker ativo e consumindo eventos com sucesso!${NC}"
    echo ""
    echo "Últimas linhas de log do Worker:"
    docker logs --tail 8 "girorapido-worker"
else
    echo -e "${YELLOW}O worker subiu, mas a mensagem de confirmação não foi detectada imediatamente.${NC}"
    echo "Verifique os logs:"
    docker logs --tail 20 "girorapido-worker"
fi

echo ""
echo "Próximo passo recomendado: ./deploy/04-frontend.sh"
