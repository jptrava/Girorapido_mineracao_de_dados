# 🚀 GiroRápido — Guia Completo de Execução e Deploy no Servidor

Este documento é o guia definitivo passo a passo para inicializar, operar e monitorar o **GiroRápido** em um servidor Linux (ex: Ubuntu, Debian).

O sistema é construído de forma desacoplada e conteinerizada. Cada serviço possui seu ciclo de vida independente e pode ser inicializado, validado e reiniciado individualmente.

---

## 📑 Sumário

1. [Visão Geral dos Componentes e Portas](#1-visão-geral-dos-componentes-e-portas)
2. [Pré-requisitos do Servidor](#2-pré-requisitos-do-servidor)
3. [Instalação e Configuração Inicial](#3-instalação-e-configuração-inicial)
4. [Execução dos Serviços (Passo a Passo Individual)](#4-execução-dos-serviços-passo-a-passo-individual)
5. [Uso do Menu Interativo](#5-uso-do-menu-interativo)
6. [Rotinas de Coleta e Verificação de Anúncios](#6-rotinas-de-coleta-e-verificação-de-anúncios)
7. [Agendamento Automático via Cron](#7-agendamento-automático-via-cron)
8. [Verificação de Saúde e Diagnóstico](#8-verificação-de-saúde-e-diagnóstico)
9. [Configuração de Domínio e HTTPS (Opcional)](#9-configuração-de-domínio-e-https-opcional)
10. [Resolução de Problemas (Troubleshooting)](#10-resolução-de-problemas-troubleshooting)

---

## 1. Visão Geral dos Componentes e Portas

O sistema roda em containers Docker isolados comunicando-se através da rede interna `giro-internal`:

| Componente | Container Docker | Tecnologia | Porta Exposta | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| **Infra: Banco** | `girorapido-postgres` | PostgreSQL 16 | Interna (5432) | Banco relacional onde residem os anúncios e métricas. |
| **Infra: Fila** | `girorapido-redis` | Redis 7 | Interna (6379) | Buffer de eventos via Redis Stream (`girorapido:events`). |
| **Backend API** | `girorapido-api` | Java 21 + Spring Boot 3 | `8080` (host) | API REST (Auth JWT, métricas e ranking) + Migrations Flyway. |
| **Worker** | `girorapido-worker` | Java 21 + Spring Boot 3 | Nenhuma (background) | Consome a fila Redis, normaliza veículos e roda jobs de liquidez. |
| **Frontend** | `girorapido-frontend` | React 19 + Vite + Nginx | `80` (host) | Landing page (`/`), cadastro (`/criar-conta`) e dashboard do lojista (`/dashboard`). |
| **Scraper** | `girorapido-scraper` | Node.js 20 + TypeScript | Sob demanda / Cron | Coleta anúncios da Webmotors e publica no Redis. |
| **Verificador**| `girorapido-scraper` | Node.js 20 + TypeScript | Sob demanda / Cron | Checa se anúncios ativos continuam no ar ou se foram vendidos. |

---

## 2. Pré-requisitos do Servidor

Para rodar a stack no servidor, são necessários apenas **Docker** e **Docker Compose (v2)**.

### Se o Docker ainda não estiver instalado no seu servidor:

```bash
# 1. Instalar Docker Engine
curl -fsSL https://get.docker.com | sudo sh

# 2. Permitir que seu usuário execute o docker sem 'sudo'
sudo usermod -aG docker $USER

# 3. Aplicar o novo grupo (ou faça logout e login novamente no SSH)
newgrp docker

# 4. Validar se o Docker e o Compose estão funcionando:
docker --version
docker compose version
```

---

## 3. Instalação e Configuração Inicial

### Passo 3.1: Acessar a pasta do repositório
No seu servidor, navegue até o diretório onde o projeto está clonado:
```bash
cd /caminho/para/GiroRapido
```

### Passo 3.2: Configurar o arquivo de variáveis de ambiente (`.env`)
Copie o modelo de produção para a raiz do repositório:
```bash
cp infrastructure/.env.example .env
```

Abra o arquivo `.env` para edição:
```bash
nano .env
```

> ⚠️ **IMPORTANTE: Altere os segredos obrigatórios:**
> - `POSTGRES_PASSWORD`: Defina uma senha forte para o PostgreSQL.
> - `API_SECRET_KEY`: Defina uma chave segura de pelo menos 32 caracteres (usada para assinatura de tokens JWT).
> - `FRONTEND_PORT`: Porta onde o site responderá (padrão: `80`).
> - `API_PORT`: Porta da API REST (padrão: `8080`).

Salve com `Ctrl + O`, `Enter` e saia com `Ctrl + X`.

### Passo 3.3: Validar os pré-requisitos do servidor
Execute o script de checagem para garantir que o ambiente está correto:
```bash
./deploy/00-check-prereqs.sh
```
Se tudo estiver correto, você verá a mensagem: `✅ Todos os pré-requisitos estão OK!`.

---

## 4. Execução dos Serviços (Passo a Passo Individual)

A inicialização é modular e deve seguir a ordem natural de dependências:

### Etapa 1: Iniciar PostgreSQL e Redis
```bash
./deploy/01-infra.sh
```
- **O que faz:** Sobe `girorapido-postgres` e `girorapido-redis` e aguarda os healthchecks (`pg_isready` e `redis-cli ping`) ficarem saudáveis.

### Etapa 2: Iniciar Backend REST API (Aplica as Migrations)
```bash
./deploy/02-backend.sh
```
- **O que faz:** Compila a imagem do backend, inicia a API na porta `8080`, executa automaticamente o Flyway para criar todas as tabelas e schemas do banco, e aguarda o endpoint `/actuator/health/liveness` responder HTTP 200.
- **Swagger UI:** Disponível em `http://IP_DO_SERVIDOR:8080/swagger-ui.html`.

### Etapa 3: Iniciar Worker de Processamento
```bash
./deploy/03-worker.sh
```
- **O que faz:** Sobe o Worker Java que conecta no Redis Stream (`girorapido:events`) e no PostgreSQL. Ele aguarda novos anúncios coletados, realiza a normalização canônica dos modelos e executa os cálculos periódicos do Score de Giro.

### Etapa 4: Iniciar Frontend Web (React + Nginx)
```bash
./deploy/04-frontend.sh
```
- **O que faz:** Faz o build estático otimizado de produção do React e sobe o Nginx na porta `80` (ou na porta definida em `FRONTEND_PORT`).
- **Acesso Web:** Abra no navegador `http://IP_DO_SERVIDOR`.

---

## 5. Uso do Menu Interativo

Para facilitar a operação diária diretamente no terminal SSH sem precisar digitar caminhos de scripts, você pode usar o **Menu Interativo**:

```bash
./deploy/menu.sh
```

O menu permite:
- Executar qualquer uma das etapas `0` a `4` individualmente;
- Disparar o Scraper ou o Verificador com ou sem modo de simulação (`--dry-run`);
- Visualizar status completo dos containers e contagem de registros;
- Acompanhar logs em tempo real (`tail -f`) de qualquer container;
- Carregar dados de demonstração (seed opcional);
- Pausar e parar serviços de forma segura.

---

## 6. Rotinas de Coleta e Verificação de Anúncios

Diferente do Backend e do Worker (que ficam ligados 24 horas por dia), o **Scraper** e o **Verificador de Status** são processos sob demanda — eles executam sua tarefa e finalizam.

### 🚗 Disparar o Scraper de Coleta (Webmotors)
Coleta os anúncios e os envia ao Redis Stream para que o Worker processe:

```bash
# Execução normal (grava dados na fila):
./deploy/05-scraper.sh

# Modo Simulação (apenas consulta o portal, sem enviar para a fila):
./deploy/05-scraper.sh --dry-run
```

### 🔍 Disparar o Verificador Ativo de Status (Detecção de Vendas)
Consulta todos os anúncios com status `ACTIVE` no banco de dados e valida diretamente na API interna da Webmotors se continuam à venda ou se foram vendidos/removidos:

```bash
# Execução normal (atualiza status para SOLD e calcula tempo de pátio):
./deploy/06-checker.sh

# Modo Simulação (apenas testa e exibe no terminal sem alterar o banco):
./deploy/06-checker.sh --dry-run
```

---

## 7. Agendamento Automático via Cron

Para manter os dados de mercado sempre atualizados no servidor sem precisar rodar comandos manuais, configure o **Cron** do Linux para executar as rotinas em intervalos definidos.

Abra o agendador do seu usuário no servidor:
```bash
crontab -e
```

Adicione as linhas abaixo ao final do arquivo (substitua `/caminho/para/GiroRapido` pelo caminho real da pasta no seu servidor):

```cron
# ── GiroRápido: Rotinas Periódicas de Mercado ─────────────────

# 1. Coletar novos anúncios da Webmotors a cada 6 horas (00:00, 06:00, 12:00, 18:00)
0 */6 * * * cd /caminho/para/GiroRapido && ./deploy/05-scraper.sh >> /caminho/para/GiroRapido/scraper.log 2>&1

# 2. Verificar se anúncios ativos foram vendidos (diariamente às 03:00 da manhã)
0 3 * * * cd /caminho/para/GiroRapido && ./deploy/06-checker.sh >> /caminho/para/GiroRapido/checker.log 2>&1
```

Para verificar se o agendamento foi salvo:
```bash
crontab -l
```

---

## 8. Verificação de Saúde e Diagnóstico

### Script Rápido de Status:
```bash
./deploy/status.sh
```
Exibe:
1. Status de saúde de cada container;
2. Uso de CPU e Memória RAM de cada serviço;
3. Quantidade de anúncios ativos, vendidos e modelos cadastrados no banco;
4. Quantidade de mensagens na fila do Redis.

### Comandos Manuais Úteis:

#### Inspecionar logs de um serviço específico:
```bash
docker logs -f --tail 100 girorapido-api
docker logs -f --tail 100 girorapido-worker
docker logs -f --tail 100 girorapido-frontend
```

#### Testar API diretamente no terminal do servidor:
```bash
curl -I http://localhost:8080/actuator/health/liveness
```

#### Inspecionar anúncios diretamente no PostgreSQL:
```bash
docker exec -it girorapido-postgres psql -U postgres -d girorapido_db -c "
SELECT external_id, portal, normalized_model, price, status, first_seen_at, last_seen_at 
FROM listings 
ORDER BY id DESC LIMIT 5;
"
```

#### Parar os serviços de forma controlada:
```bash
# Parar todos os containers:
./deploy/stop.sh

# Ou parar apenas um serviço específico:
./deploy/stop.sh api
```

---

## 9. Configuração de Domínio e HTTPS (Opcional)

Se você já possui um domínio apontado para o IP do seu servidor (ex: `app.seudominio.com.br`), recomendamos utilizar o **Nginx** no host como Proxy Reverso com certificado SSL gratuito via **Certbot (Let's Encrypt)**.

### Instalar Nginx e Certbot no Host:
```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
```

### Criar configuração do domínio (`/etc/nginx/sites-available/girorapido`):
```nginx
server {
    server_name app.seudominio.com.br;

    # Frontend (React)
    location / {
        proxy_pass http://127.0.0.1:80;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # Backend API (rotas /api/ e /swagger-ui/)
    location /api/ {
        proxy_pass http://127.0.0.1:8080/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Ativar o site e gerar o certificado SSL:
```bash
sudo ln -s /etc/nginx/sites-available/girorapido /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
sudo certbot --nginx -d app.seudominio.com.br
```

---

## 10. Resolução de Problemas (Troubleshooting)

### 1. Erro: `permission denied while trying to connect to the Docker daemon socket`
- **Causa:** O usuário do Linux não tem permissão para rodar Docker sem `sudo`.
- **Solução:**
  ```bash
  sudo usermod -aG docker $USER
  newgrp docker
  ```

### 2. Erro: Porta 80 ou 8080 já em uso (`bind: address already in use`)
- **Causa:** Outro serviço (ex: Apache ou Nginx do host) está ouvindo na mesma porta.
- **Solução:**
  Descubra o processo que está usando a porta:
  ```bash
  sudo ss -tulpn | grep ':80 '
  ```
  Se for o Apache do sistema: `sudo systemctl stop apache2 && sudo systemctl disable apache2`
  Ou altere `FRONTEND_PORT` ou `API_PORT` no arquivo `.env`.

### 3. O Worker não processa anúncios
- **Verificação:** Verifique se o Redis está online e se o consumer group foi registrado:
  ```bash
  docker logs --tail 50 girorapido-worker
  docker exec -it girorapido-redis redis-cli XINFO GROUPS girorapido:events
  ```

### 4. Anúncios não são salvos como vendidos
- **Verificação:** Rode o verificador de status e confira os logs:
  ```bash
  ./deploy/06-checker.sh
  ```
  Certifique-se de que há anúncios com status `ACTIVE` no banco de dados para serem testados.

---

**GiroRápido — Inteligência de Liquidez Automotiva**
