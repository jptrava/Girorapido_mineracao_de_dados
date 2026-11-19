#!/usr/bin/env bash
# ============================================================
# GiroRápido — Script de Deploy / Atualização Rápida na VPS
# Uso:
#   ./deploy.sh frontend        # Atualiza só o frontend (React/Vite/Nginx)
#   ./deploy.sh backend         # Atualiza só o backend (Spring Boot API)
#   ./deploy.sh worker          # Atualiza só o worker (GiroEngine / jobs)
#   ./deploy.sh scraper         # Rebuilda a imagem do scraper / verificador
#   ./deploy.sh all             # Atualiza a stack inteira
#
# Comandos de Execução Sob Demanda:
#   ./deploy.sh run-scraper     # Inicia o scraper em background
#   ./deploy.sh run-scraper --fg# Roda o scraper na tela (foreground)
#   ./deploy.sh logs-scraper    # Acompanha os logs do scraper ao vivo
#   ./deploy.sh run-checker     # Inicia o verificador em background
#   ./deploy.sh run-checker --fg# Roda o verificador na tela (foreground)
#   ./deploy.sh logs-checker    # Acompanha os logs do verificador ao vivo
#   ./deploy.sh run-enricher    # Inicia o enriquecedor em background
#   ./deploy.sh logs-enricher   # Acompanha os logs do enriquecedor ao vivo
#   ./deploy.sh run-olx-busca   # Busca semanal de particulares na OLX (background; --fg na tela)
#   ./deploy.sh run-olx-verifica# Verifica os anúncios de particular pela URL (background; --fg na tela)
#   ./deploy.sh logs-olx        # Logs da busca / verificação da OLX (a que estiver rodando)
# ============================================================

set -e

SERVICE="${1:-all}"
COMPOSE_FILE="infrastructure/docker-compose.prod.yml"

echo "=================================================="
echo "🚀 GiroRápido — Deploy Contínuo na VPS"
echo "=================================================="

# Se for comando de execução sob demanda (run-* ou log-*), não força git pull
if [[ "$SERVICE" =~ ^(run-|log-|logs-) ]]; then
  case "$SERVICE" in
    run-scraper)
      mkdir -p apps/scraper/data && chmod -R 777 apps/scraper/data 2>/dev/null || true

      if [[ "$2" == "--fg" ]]; then
        echo "🕷️ Executando Orquestrador do Scraper em primeiro plano..."
        docker compose -f "$COMPOSE_FILE" run --rm scraper "${@:3}"
      else
        echo "🕷️ Iniciando Orquestrador do Scraper em SEGUNDO PLANO..."
        docker rm -f girorapido-scraper 2>/dev/null || true
        # Sem --rm no -d para os logs ficarem sempre disponíveis mesmo se o container sair
        docker compose -f "$COMPOSE_FILE" run -d --name girorapido-scraper scraper "${@:2}"
        echo ""
        echo "✅ Scraper iniciado em segundo plano com sucesso!"
        echo "💡 Você já pode fechar o terminal ou o notebook com segurança."
        echo ""
        echo "📋 Para acompanhar os logs em tempo real a qualquer momento, execute:"
        echo "   ./deploy.sh logs-scraper"
      fi
      ;;
    log-scraper|logs-scraper)
      echo "📋 Conectando aos logs do Scraper..."
      echo "💡 Pressione Ctrl+C a qualquer momento para sair (o scraper continuará rodando)."
      echo "--------------------------------------------------"
      docker logs -f girorapido-scraper
      ;;
    run-checker)
      if [[ "$2" == "--fg" ]]; then
        echo "🔍 Executando Verificador de Status em primeiro plano..."
        docker compose -f "$COMPOSE_FILE" run --rm scraper dist/checker/index.js "${@:3}"
      else
        echo "🔍 Iniciando Verificador de Status em SEGUNDO PLANO..."
        docker rm -f girorapido-checker 2>/dev/null || true
        docker compose -f "$COMPOSE_FILE" run -d --name girorapido-checker scraper dist/checker/index.js "${@:2}"
        echo ""
        echo "✅ Verificador iniciado em segundo plano com sucesso!"
        echo "💡 Você já pode fechar o terminal ou o notebook com segurança."
        echo ""
        echo "📋 Para acompanhar os logs em tempo real a qualquer momento, execute:"
        echo "   ./deploy.sh logs-checker"
      fi
      ;;
    log-checker|logs-checker)
      echo "📋 Conectando aos logs do Verificador..."
      echo "💡 Pressione Ctrl+C a qualquer momento para sair (o verificador continuará rodando)."
      echo "--------------------------------------------------"
      docker logs -f girorapido-checker
      ;;
    run-olx-busca|run-olx-verifica)
      case "$SERVICE" in
        run-olx-busca)    OLX_JOB="olx/busca.js";    OLX_NAME="girorapido-olx-busca" ;;
        run-olx-verifica) OLX_JOB="olx/verifica.js"; OLX_NAME="girorapido-olx-verifica" ;;
      esac
      if [[ "$2" == "--fg" ]]; then
        echo "🛒 Executando $OLX_JOB em primeiro plano..."
        docker compose -f "$COMPOSE_FILE" run --rm scraper "dist/$OLX_JOB" "${@:3}"
      else
        echo "🛒 Iniciando $OLX_JOB em SEGUNDO PLANO..."
        docker rm -f "$OLX_NAME" 2>/dev/null || true
        docker compose -f "$COMPOSE_FILE" run -d --name "$OLX_NAME" scraper "dist/$OLX_JOB" "${@:2}"
        echo ""
        echo "✅ Iniciado. Para acompanhar: ./deploy.sh logs-olx"
      fi
      ;;
    logs-olx)
      docker logs -f "$(docker ps -a --filter name=girorapido-olx --format '{{.Names}}' | head -1)"
      ;;
    run-enricher)
      if [[ "$2" == "--fg" ]]; then
        echo "📅 Executando Enriquecedor de Datas em primeiro plano..."
        docker compose -f "$COMPOSE_FILE" run --rm scraper dist/enricher/index.js "${@:3}"
      else
        echo "📅 Iniciando Enriquecedor de Datas em SEGUNDO PLANO..."
        docker rm -f girorapido-enricher 2>/dev/null || true
        docker compose -f "$COMPOSE_FILE" run -d --name girorapido-enricher scraper dist/enricher/index.js "${@:2}"
        echo ""
        echo "✅ Enriquecedor iniciado em segundo plano com sucesso!"
        echo "💡 Você já pode fechar o terminal ou o notebook com segurança."
        echo ""
        echo "📋 Para acompanhar os logs em tempo real a qualquer momento, execute:"
        echo "   ./deploy.sh logs-enricher"
      fi
      ;;
    log-enricher|logs-enricher)
      echo "📋 Conectando aos logs do Enriquecedor..."
      echo "💡 Pressione Ctrl+C a qualquer momento para sair (o enriquecedor continuará rodando)."
      echo "--------------------------------------------------"
      docker logs -f girorapido-enricher
      ;;
  esac
  echo "=================================================="
  echo "🎉 Operação concluída com sucesso!"
  echo "=================================================="
  exit 0
fi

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
    docker compose -f "$COMPOSE_FILE" build --no-cache scraper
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
    echo "Opções válidas de build: frontend | backend | worker | scraper | all"
    echo "Opções de execução: run-scraper | logs-scraper | run-checker | logs-checker | run-enricher | logs-enricher"
    exit 1
    ;;
esac

echo "=================================================="
echo "🎉 Operação concluída com sucesso!"
echo "=================================================="
