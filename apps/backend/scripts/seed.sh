#!/bin/bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$DIR/../../../infrastructure/docker-compose.yml"

echo "Carregando seed..."
docker compose -f "$COMPOSE_FILE" exec -T postgres psql -U postgres -d girorapido_db < "$DIR/seed.sql"

echo "✓ Seed carregado!"
echo ""
echo "Dados:"
echo "  • ~3.150 anúncios ATIVOS (5 UFs, anos 2017–2023) + catálogo + histórico de preço"
echo "  • ~7.600 anúncios VENDIDOS (30d) + vendas antigas fora da janela"
echo "  • Oportunidades de particular fictícias (private_targets + private_listings)"
echo "  • Usuários: admin@girorapido.com / user@girorapido.com (senha: admin1234)"
echo ""
echo "✓ Métricas calculadas com sucesso! Acesse: http://localhost:5173/dashboard"
