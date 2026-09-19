#!/usr/bin/env bash
set -e

# ==============================================================================
# GiroRápido — 00: Verificação de Pré-requisitos do Servidor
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
echo -e "${BOLD} 🔍 GiroRápido — Verificação de Pré-requisitos do Servidor${NC}"
echo -e "${BOLD}${BLUE}============================================================${NC}"

ERRORS=0
WARNINGS=0

# 1. Docker
if command -v docker >/dev/null 2>&1; then
    DOCKER_VERSION=$(docker --version)
    echo -e " [${GREEN}OK${NC}] Docker instalado: ${DOCKER_VERSION}"
else
    echo -e " [${RED}FALHA${NC}] Docker não encontrado! Instale o Docker antes de prosseguir."
    echo -e "       Guia: curl -fsSL https://get.docker.com | sh"
    ERRORS=$((ERRORS + 1))
fi

# 2. Docker Compose
if docker compose version >/dev/null 2>&1; then
    COMPOSE_VERSION=$(docker compose version)
    echo -e " [${GREEN}OK${NC}] Docker Compose v2 disponível: ${COMPOSE_VERSION}"
else
    echo -e " [${RED}FALHA${NC}] Docker Compose (plugin v2) não encontrado!"
    ERRORS=$((ERRORS + 1))
fi

# 3. Permissão de Docker
if docker info >/dev/null 2>&1; then
    echo -e " [${GREEN}OK${NC}] Permissão de acesso ao daemon do Docker confirmada."
else
    echo -e " [${RED}FALHA${NC}] Sem permissão para falar com o daemon do Docker."
    echo -e "       Execute com sudo ou adicione seu usuário ao grupo docker: sudo usermod -aG docker \$USER"
    ERRORS=$((ERRORS + 1))
fi

# 4. Arquivo .env
if [ -f "$ENV_FILE" ]; then
    echo -e " [${GREEN}OK${NC}] Arquivo .env encontrado na raiz: $ENV_FILE"
    
    # Carrega variáveis para validação sem exportar
    POSTGRES_PASS=$(grep -E '^POSTGRES_PASSWORD=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)
    API_SECRET=$(grep -E '^API_SECRET_KEY=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)
    FRONTEND_PORT=$(grep -E '^FRONTEND_PORT=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)
    API_PORT=$(grep -E '^API_PORT=' "$ENV_FILE" | cut -d '=' -f2- | tr -d '"' | tr -d "'" || true)

    FRONTEND_PORT="${FRONTEND_PORT:-80}"
    API_PORT="${API_PORT:-8080}"

    if [ "$POSTGRES_PASS" = "TROQUE_ESTA_SENHA_POSTGRES" ] || [ -z "$POSTGRES_PASS" ]; then
        echo -e " [${YELLOW}AVISO${NC}] POSTGRES_PASSWORD no .env ainda está com o valor padrão ou vazio!"
        WARNINGS=$((WARNINGS + 1))
    fi

    if [ "$API_SECRET" = "TROQUE_ESTA_CHAVE_SECRETA_DA_API" ] || [ -z "$API_SECRET" ]; then
        echo -e " [${YELLOW}AVISO${NC}] API_SECRET_KEY no .env ainda está com o valor padrão ou vazio!"
        WARNINGS=$((WARNINGS + 1))
    fi
else
    echo -e " [${RED}FALHA${NC}] Arquivo .env não encontrado na raiz!"
    echo -e "       Para criar: cp infrastructure/.env.example .env && nano .env"
    ERRORS=$((ERRORS + 1))
fi

# 5. Verificação de portas do Host
check_port() {
    local port=$1
    local name=$2
    if command -v ss >/dev/null 2>&1; then
        if ss -tulpn | grep -q ":$port "; then
            echo -e " [${YELLOW}AVISO${NC}] Porta $port ($name) já parece estar em uso por outro processo!"
            WARNINGS=$((WARNINGS + 1))
        else
            echo -e " [${GREEN}OK${NC}] Porta $port ($name) está livre."
        fi
    elif command -v netstat >/dev/null 2>&1; then
        if netstat -tuln | grep -q ":$port "; then
            echo -e " [${YELLOW}AVISO${NC}] Porta $port ($name) já parece estar em uso por outro processo!"
            WARNINGS=$((WARNINGS + 1))
        else
            echo -e " [${GREEN}OK${NC}] Porta $port ($name) está livre."
        fi
    fi
}

if [ -n "$FRONTEND_PORT" ]; then
    check_port "$FRONTEND_PORT" "Frontend Web"
fi
if [ -n "$API_PORT" ]; then
    check_port "$API_PORT" "Backend API"
fi

echo ""
if [ $ERRORS -gt 0 ]; then
    echo -e "${RED}${BOLD}❌ Encontrados $ERRORS erro(s) impeditivo(s). Corrija-os antes de iniciar os serviços.${NC}"
    exit 1
elif [ $WARNINGS -gt 0 ]; then
    echo -e "${YELLOW}${BOLD}⚠️  Todos os pré-requisitos essenciais foram atendidos, com $WARNINGS aviso(s).${NC}"
    exit 0
else
    echo -e "${GREEN}${BOLD}✅ Todos os pré-requisitos estão OK! O servidor está pronto para inicialização.${NC}"
    exit 0
fi
