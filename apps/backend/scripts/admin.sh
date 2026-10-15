#!/bin/bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$DIR/../../../infrastructure/docker-compose.yml"

echo "Criando usuário administrador..."
docker compose -f "$COMPOSE_FILE" exec -T postgres psql -U postgres -d girorapido_db < "$DIR/admin.sql"

echo "✓ Usuário criado com sucesso!"
echo ""
echo "Acesso ao Dashboard:"
echo "  • URL:   http://localhost:5173/login"
echo "  • Login: admin@girorapido.com"
echo "  • Senha: admin1234"
