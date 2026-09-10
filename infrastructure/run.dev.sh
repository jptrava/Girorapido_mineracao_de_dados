#!/usr/bin/env bash
set -e

# ==============================================================================
# Giro Rápido — Script de Inicialização do Ambiente de Desenvolvimento
#
# Executa os serviços em ordem:
#   1. Sobe containers do Docker Compose (PostgreSQL + Redis)
#   2. Inicia o Backend API (apps/backend/scripts/dev.sh)
#   3. Executa o script de seed para popular dados de teste
#   4. Inicia o Frontend (Vite + React) e exibe as URLs de acesso
#
# Uso:
#   ./infrastructure/run.dev.sh
#   ou dentro de infrastructure/: ./run.dev.sh
# ==============================================================================

# Diretórios base
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
INFRA_DIR="$SCRIPT_DIR"
BACKEND_DIR="$ROOT_DIR/apps/backend"
FRONTEND_DIR="$ROOT_DIR/apps/frontend"

BACKEND_PID=""
FRONTEND_PID=""

# ------------------------------------------------------------------------------
# Função de limpeza ao encerrar (Ctrl+C ou saída)
# ------------------------------------------------------------------------------
cleanup() {
    echo ""
    echo "============================================================"
    echo " Encerrando serviços locais..."
    echo "============================================================"

    if [ -n "$FRONTEND_PID" ] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
        echo "Parando Frontend (PID: $FRONTEND_PID)..."
        pkill -P "$FRONTEND_PID" 2>/dev/null || true
        kill "$FRONTEND_PID" 2>/dev/null || true
    fi

    if [ -n "$BACKEND_PID" ] && kill -0 "$BACKEND_PID" 2>/dev/null; then
        echo "Parando Backend (PID: $BACKEND_PID)..."
        pkill -P "$BACKEND_PID" 2>/dev/null || true
        kill "$BACKEND_PID" 2>/dev/null || true
    fi

    wait "$FRONTEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true

    echo "Serviços locais encerrados."
    echo "Nota: Containers Docker continuam ativos. Para parar: docker compose -f $INFRA_DIR/docker-compose.yml down"
}
trap cleanup EXIT INT TERM

# ------------------------------------------------------------------------------
# Verificação de pré-requisitos
# ------------------------------------------------------------------------------
command -v docker >/dev/null 2>&1 || { echo "ERRO: 'docker' não está instalado ou não está no PATH."; exit 1; }
command -v mvn >/dev/null 2>&1 || { echo "ERRO: 'mvn' (Maven) não está instalado ou não está no PATH."; exit 1; }
command -v npm >/dev/null 2>&1 || { echo "ERRO: 'npm' (Node.js) não está instalado ou não está no PATH."; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "ERRO: 'curl' não está instalado ou não está no PATH."; exit 1; }

# Garante existência dos arquivos .env a partir dos .env.example se necessário
if [ ! -f "$BACKEND_DIR/.env" ] && [ -f "$BACKEND_DIR/.env.example" ]; then
    echo "Criando apps/backend/.env a partir de .env.example..."
    cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
fi

if [ ! -f "$FRONTEND_DIR/.env" ] && [ -f "$FRONTEND_DIR/.env.example" ]; then
    echo "Criando apps/frontend/.env a partir de .env.example..."
    cp "$FRONTEND_DIR/.env.example" "$FRONTEND_DIR/.env"
fi

# Garante dependências do frontend instaladas
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    echo "Instalando dependências do Frontend (npm install)..."
    (cd "$FRONTEND_DIR" && npm install)
fi

# Detecta comando do Docker Compose (docker compose v2 ou docker-compose v1)
if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
else
    echo "ERRO: Docker Compose não encontrado."
    exit 1
fi

# ==============================================================================
# 1. Subir os containers do Docker Compose (Postgres + Redis)
# ==============================================================================
echo ""
echo "============================================================"
echo " [1/4] Subindo containers da infraestrutura (Docker Compose)..."
echo "============================================================"
$COMPOSE_CMD -f "$INFRA_DIR/docker-compose.yml" up -d

echo "Aguardando PostgreSQL ficar pronto para conexões..."
MAX_RETRIES=30
COUNT=0
until docker exec girorapido-postgres pg_isready -U postgres -d girorapido_db >/dev/null 2>&1; do
    COUNT=$((COUNT + 1))
    if [ $COUNT -ge $MAX_RETRIES ]; then
        echo "ERRO: Tempo limite excedido aguardando o PostgreSQL inicializar."
        exit 1
    fi
    sleep 1
done
echo "PostgreSQL pronto!"

# ==============================================================================
# 2. Subir o Backend (scripts/dev.sh)
# ==============================================================================
echo ""
echo "============================================================"
echo " [2/4] Subindo o Backend API (scripts/dev.sh)..."
echo "============================================================"
"$BACKEND_DIR/scripts/dev.sh" &
BACKEND_PID=$!

echo "Aguardando Backend inicializar e aplicar migrations (Flyway)..."
MAX_BACKEND_WAIT=90
ELAPSED=0
BACKEND_READY=false

until [ "$BACKEND_READY" = true ] || [ $ELAPSED -ge $MAX_BACKEND_WAIT ]; do
    if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
        echo "ERRO: O processo do Backend encerrou inesperadamente."
        exit 1
    fi

    # O endpoint /v3/api-docs é público e retorna 200 quando o Spring Boot + OpenAPI estão prontos
    if curl -s -f http://localhost:8080/v3/api-docs >/dev/null 2>&1; then
        BACKEND_READY=true
        break
    fi

    sleep 2
    ELAPSED=$((ELAPSED + 2))
done

if [ "$BACKEND_READY" != true ]; then
    echo "ERRO: Tempo limite ($MAX_BACKEND_WAIT s) excedido aguardando o Backend responder na porta 8080."
    exit 1
fi
echo "Backend está online em http://localhost:8080!"

# ==============================================================================
# 3. Rodar o script para popular o banco de dados para teste
# ==============================================================================
echo ""
echo "============================================================"
echo " [3/4] Populando banco de dados para teste (seed.sh)..."
echo "============================================================"
"$BACKEND_DIR/scripts/seed.sh"

# ==============================================================================
# 4. Subir o Frontend e logar onde acessar no terminal
# ==============================================================================
echo ""
echo "============================================================"
echo " [4/4] Subindo o Frontend (Vite)..."
echo "============================================================"
(cd "$FRONTEND_DIR" && npm run dev) &
FRONTEND_PID=$!

# Aguarda inicialização do servidor HTTP do Vite
MAX_FRONT_WAIT=20
FRONT_ELAPSED=0
until curl -s -I http://localhost:5173 >/dev/null 2>&1 || [ $FRONT_ELAPSED -ge $MAX_FRONT_WAIT ]; do
    sleep 1
    FRONT_ELAPSED=$((FRONT_ELAPSED + 1))
done

echo ""
echo "============================================================"
echo "            GIRO RÁPIDO — AMBIENTE DEV ATIVO                "
echo "============================================================"
echo ""
echo "  Acesse os serviços nos seguintes endereços:"
echo ""
echo "    ➜ Frontend (Dashboard):   http://localhost:5173"
echo "    ➜ Backend API:            http://localhost:8080"
echo "    ➜ Swagger UI:             http://localhost:8080/swagger-ui.html"
echo "    ➜ OpenAPI Docs:           http://localhost:8080/v3/api-docs"
echo "    ➜ PostgreSQL:             localhost:5432 (db: girorapido_db)"
echo "    ➜ Redis:                  localhost:6379"
echo ""
echo "  Credenciais de teste cadastradas (Seed):"
echo "    ➜ Email: admin@girorapido.com"
echo "    ➜ Senha: admin1234"
echo ""
echo "============================================================"
echo " Pressione Ctrl+C para encerrar todos os serviços locais.   "
echo "============================================================"
echo ""

# Aguarda indefinidamente os processos em background
wait
