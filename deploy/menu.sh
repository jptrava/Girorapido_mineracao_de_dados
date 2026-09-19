#!/usr/bin/env bash

# ==============================================================================
# GiroRápido — Menu Interativo de Operação no Servidor
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Cores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

pause() {
    echo ""
    read -rp "Pressione [ENTER] para voltar ao menu..."
}

while true; do
    clear
    echo -e "${BOLD}${CYAN}============================================================${NC}"
    echo -e "${BOLD} ⚡ GiroRápido — Gerenciador de Serviços no Servidor${NC}"
    echo -e "${BOLD}${CYAN}============================================================${NC}"
    echo -e " ${BOLD}Etapas de Inicialização Individual:${NC}"
    echo -e "   ${CYAN}0)${NC} Verificar Pré-requisitos & Portas       ${YELLOW}(00-check-prereqs.sh)${NC}"
    echo -e "   ${CYAN}1)${NC} Iniciar PostgreSQL 16 & Redis 7         ${GREEN}(01-infra.sh)${NC}"
    echo -e "   ${CYAN}2)${NC} Iniciar Backend REST API & Flyway       ${GREEN}(02-backend.sh)${NC}"
    echo -e "   ${CYAN}3)${NC} Iniciar Worker de Processamento         ${GREEN}(03-worker.sh)${NC}"
    echo -e "   ${CYAN}4)${NC} Iniciar Frontend Web (React + Nginx)    ${GREEN}(04-frontend.sh)${NC}"
    echo ""
    echo -e " ${BOLD}Rotinas Sob Demanda:${NC}"
    echo -e "   ${CYAN}5)${NC} Executar Scraper Webmotors (Coleta)     ${BLUE}(05-scraper.sh)${NC}"
    echo -e "   ${CYAN}6)${NC} Executar Verificador Ativo de Vendas    ${BLUE}(06-checker.sh)${NC}"
    echo ""
    echo -e " ${BOLD}Monitoramento & Gestão:${NC}"
    echo -e "   ${CYAN}7)${NC} Ver Status dos Containers & Métricas    ${BOLD}(status.sh)${NC}"
    echo -e "   ${CYAN}8)${NC} Acompanhar Logs em Tempo Real (docker logs)"
    echo -e "   ${CYAN}9)${NC} Carregar Seed de Teste (Opcional)       ${YELLOW}(seed-optional.sh)${NC}"
    echo -e "  ${CYAN}10)${NC} Parar Serviços                          ${RED}(stop.sh)${NC}"
    echo ""
    echo -e "   ${RED}00)${NC} Sair do Menu"
    echo -e "${BOLD}${CYAN}============================================================${NC}"
    read -rp " Escolha uma opção [0-10, 00]: " OPTION

    case $OPTION in
        0)
            echo ""
            "$SCRIPT_DIR/00-check-prereqs.sh"
            pause
            ;;
        1)
            echo ""
            "$SCRIPT_DIR/01-infra.sh"
            pause
            ;;
        2)
            echo ""
            "$SCRIPT_DIR/02-backend.sh"
            pause
            ;;
        3)
            echo ""
            "$SCRIPT_DIR/03-worker.sh"
            pause
            ;;
        4)
            echo ""
            "$SCRIPT_DIR/04-frontend.sh"
            pause
            ;;
        5)
            echo ""
            echo "Opções para o Scraper:"
            echo "  1) Execução Normal (publica no Redis Stream)"
            echo "  2) Simulação (DRY_RUN - não publica)"
            read -rp "Escolha [1 ou 2]: " SCRAPER_OPT
            if [ "$SCRAPER_OPT" = "2" ]; then
                "$SCRIPT_DIR/05-scraper.sh" --dry-run
            else
                "$SCRIPT_DIR/05-scraper.sh"
            fi
            pause
            ;;
        6)
            echo ""
            echo "Opções para o Verificador:"
            echo "  1) Execução Real (atualiza status SOLD no Postgres)"
            echo "  2) Simulação (DRY_RUN - apenas imprime status)"
            read -rp "Escolha [1 ou 2]: " CHECK_OPT
            if [ "$CHECK_OPT" = "2" ]; then
                "$SCRIPT_DIR/06-checker.sh" --dry-run
            else
                "$SCRIPT_DIR/06-checker.sh"
            fi
            pause
            ;;
        7)
            echo ""
            "$SCRIPT_DIR/status.sh"
            pause
            ;;
        8)
            echo ""
            echo "Qual container deseja acompanhar?"
            echo "  1) girorapido-api"
            echo "  2) girorapido-worker"
            echo "  3) girorapido-frontend"
            echo "  4) girorapido-postgres"
            echo "  5) girorapido-redis"
            read -rp "Escolha [1-5]: " LOG_OPT
            case $LOG_OPT in
                1) docker logs -f --tail 100 girorapido-api ;;
                2) docker logs -f --tail 100 girorapido-worker ;;
                3) docker logs -f --tail 100 girorapido-frontend ;;
                4) docker logs -f --tail 100 girorapido-postgres ;;
                5) docker logs -f --tail 100 girorapido-redis ;;
                *) echo "Opção inválida." ;;
            esac
            pause
            ;;
        9)
            echo ""
            "$SCRIPT_DIR/seed-optional.sh"
            pause
            ;;
        10)
            echo ""
            "$SCRIPT_DIR/stop.sh"
            pause
            ;;
        00|q|Q)
            echo -e "\nSaindo do gerenciador GiroRápido. Até logo!"
            exit 0
            ;;
        *)
            echo -e "\nOpção inválida: $OPTION"
            sleep 1
            ;;
    esac
done
