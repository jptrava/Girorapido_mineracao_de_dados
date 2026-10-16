#!/usr/bin/env bash
# ============================================================
# GiroRápido — Script de Deploy / Atualização Rápida na VPS
# Uso:
#   ./deploy.sh frontend        # Atualiza só o frontend (React/Vite/Nginx)
#   ./deploy.sh backend         # Atualiza só o backend (Spring Boot API)
#   ./deploy.sh worker          # Atualiza só o worker (GiroEngine / jobs)
#   ./deploy.sh scraper         # Rebuilda a imagem do scraper / verificador
#   ./deploy.sh all             # Atualiza a stack inteira
# ============================================================

set -e

SERVICE="${1:-all}"
COMPOSE_FILE="infrastructure/docker-compose.prod.yml"

echo "=================================================="
echo "🚀 GiroRápido — Deploy Contínuo na VPS"
echo "=================================================="

# 1. Puxar alterações do repositório
echo "📥 1. Atualizando repositório via git pull..."
git pull

# 2. Executar rebuild conforme o serviço desejado
case "$SERVICE" in
  frontend)
    echo "🎨 2. Reconstruindo e reiniciando Frontend..."
    docker compose -f "$COMPOSE_FILE" up -d --build frontend
    echo "✅ Frontend atualizado com sucesso!"
    echo "📋 Logs recentes:"
    docker compose -f "$COMPOSE_FILE" logs --tail 20 frontend
    ;;
  backend)
    echo "☕ 2. Reconstruindo e reiniciando Backend..."
    docker compose -f "$COMPOSE_FILE" up -d --build backend
    echo "✅ Backend atualizado com sucesso!"
    echo "📋 Logs recentes:"
    docker compose -f "$COMPOSE_FILE" logs --tail 20 backend
    ;;
  worker)
    echo "⚙️ 2. Reconstruindo e reiniciando Worker..."
    docker compose -f "$COMPOSE_FILE" up -d --build worker
    echo "✅ Worker atualizado com sucesso!"
    echo "📋 Logs recentes:"
    docker compose -f "$COMPOSE_FILE" logs --tail 20 worker
    ;;
  scraper)
    echo "🕷️ 2. Reconstruindo imagem do Scraper / Verificador..."
    docker compose -f "$COMPOSE_FILE" build scraper
    echo "✅ Imagem do Scraper reconstruída com sucesso!"
    ;;
  all)
    echo "🔄 2. Reconstruindo e reiniciando todos os serviços..."
    docker compose -f "$COMPOSE_FILE" up -d --build
    echo "✅ Stack inteira atualizada com sucesso!"
    docker compose -f "$COMPOSE_FILE" ps
    ;;
  *)
    echo "❌ Serviço desconhecido: '$SERVICE'"
    echo "Opções válidas: frontend | backend | worker | scraper | all"
    exit 1
    ;;
esac

echo "=================================================="
echo "🎉 Operação concluída com sucesso!"
echo "=================================================="
