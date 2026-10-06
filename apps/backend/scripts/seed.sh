#!/bin/bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$DIR/../../../infrastructure/docker-compose.yml"
DB_NAME="girorapido_db"
DB_USER="postgres"

echo "Aplicando seed no banco '$DB_NAME' (compose de dev)..."

docker compose -f "$COMPOSE_FILE" exec -T postgres psql -U "$DB_USER" -d "$DB_NAME" < "$DIR/seed.sql"

echo "=========================================="
echo "Dados mockados inseridos com sucesso!"
echo "=========================================="
echo "Usuário de teste:"
echo "  Email: admin@girorapido.com"
echo "  Senha: admin1234"
echo ""
echo "Endpoints prontos para testar no Swagger:"
echo "  1. POST /auth/login (admin@girorapido.com / admin1234)"
echo "  2. GET  /ranking?region=SP"
echo "  3. GET  /ranking/details?region=SP&model=HONDA%20CIVIC"
echo "=========================================="
