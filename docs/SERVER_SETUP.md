# 🚀 GiroRápido — Guia Completo de Execução e Deploy no Servidor

Este documento é o guia definitivo passo a passo para inicializar, operar e monitorar o **GiroRápido** em um servidor Linux (ex: Ubuntu, Debian).

O sistema é construído de forma desacoplada e conteinerizada. Cada serviço possui seu ciclo de vida independente e pode ser inicializado, validado e reiniciado individualmente.

---

## 📑 Sumário

1. [Visão Geral dos Componentes e Portas](#1-visão-geral-dos-componentes-e-portas)
2. [Pré-requisitos do Servidor](#2-pré-requisitos-do-servidor)
3. [Instalação e Configuração Inicial](#3-instalação-e-configuração-inicial)
4. [Subindo a Stack](#4-subindo-a-stack)
5. [Rotinas de Coleta e Verificação de Anúncios](#5-rotinas-de-coleta-e-verificação-de-anúncios)
6. [Agendamento Automático via Cron](#6-agendamento-automático-via-cron)
7. [Verificação de Saúde e Diagnóstico](#7-verificação-de-saúde-e-diagnóstico)
8. [Configuração de Domínio e HTTPS (Opcional)](#8-configuração-de-domínio-e-https-opcional)
9. [Resolução de Problemas (Troubleshooting)](#9-resolução-de-problemas-troubleshooting)

---

## 1. Visão Geral dos Componentes e Portas

O sistema roda em containers Docker isolados comunicando-se através da rede interna `giro-internal`:

Serviços do `infrastructure/docker-compose.prod.yml` (cada app tem `Dockerfile` e `.env` na própria pasta em `apps/`):

| Componente | Serviço no compose | Tecnologia | Porta Exposta | Descrição |
| :--- | :--- | :--- | :--- | :--- |
| **Infra: Banco** | `postgres` | PostgreSQL 16 | Interna (5432) | Banco relacional onde residem os anúncios e métricas. |
| **Infra: Fila** | `redis` | Redis 7 | Interna (6379) | Buffer de eventos via Redis Stream (`girorapido:events`). |
| **Backend API** | `backend` | Java 21 + Spring Boot 3 | `127.0.0.1:8080` (só no host; público via Nginx do frontend) | API REST (Auth JWT, métricas e ranking) + Migrations Flyway. |
| **Worker** | `worker` | Java 21 + Spring Boot 3 | Nenhuma (background) | Consome a fila Redis, normaliza veículos e roda jobs de liquidez. |
| **Frontend** | `frontend` | React 19 + Vite + Nginx | `80` (host) | Landing page (`/`), cadastro (`/create-account`) e dashboard do lojista (`/dashboard`). |
| **Scraper** | `scraper` | Node.js 20 + TypeScript | Sob demanda / Cron | Coleta anúncios da Webmotors e publica no Redis. |
| **Verificador**| `scraper` | Node.js 20 + TypeScript | Sob demanda / Cron | Checa se anúncios ativos continuam no ar ou se foram vendidos. |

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

### Passo 3.2: Configurar o `.env` de cada app
Não existe `.env` na raiz nem em `infrastructure/`: cada app lê o próprio arquivo via `env_file`.
```bash
for app in backend worker scraper; do cp apps/$app/.env.example apps/$app/.env; done
```

> ⚠️ **IMPORTANTE: troque os valores de dev:**
> - `SPRING_DATASOURCE_URL` (backend e worker) e `DATABASE_URL` (scraper): use a senha real do Postgres na connection string.
> - Hosts dentro da rede do compose: `postgres` e `redis` (não `localhost`) em `SPRING_DATASOURCE_URL`, `DATABASE_URL` e `REDIS_URL` (worker e scraper).
> - `SPRING_JWT_SECRET` (backend): chave aleatória de pelo menos 32 caracteres.
> - Stripe (backend): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_STANDARD`, `STRIPE_PRICE_ULTIMATE` (chaves **live**) e `FRONTEND_URL=https://seu-dominio`. Sem a chave secreta o cadastro responde 503. Passo a passo em [stripe.md](stripe.md).
> - O frontend de produção não usa `.env`: o Nginx faz o proxy para o backend.

---

## 4. Subindo a Stack Inicial

```bash
# Primeira subida: a senha inicializa o volume do Postgres (mesma das connection strings).
POSTGRES_PASSWORD='...' docker compose -f infrastructure/docker-compose.prod.yml up -d --build
```
- Com o volume já criado, a variável não é mais lida; os demais comandos rodam sem ela.
- O compose garante a ordem: Postgres/Redis healthy → Backend (aplica as migrations do Flyway) healthy → Worker e Frontend.
- **Acesso Web:** `http://IP_DO_SERVIDOR`. Swagger em `http://IP_DO_SERVIDOR/swagger-ui.html` (proxy do Nginx).
- Parar: `docker compose -f infrastructure/docker-compose.prod.yml stop` (ou `stop <serviço>`). `down -v` **apaga os dados do banco**.

---

## 4.1. Como Atualizar a Aplicação após Alterações no Código (Deploy Contínuo)

Sempre que você alterar o código no seu repositório local e quiser refletir na VPS, o fluxo é simples e **não derruba o banco de dados nem apaga dados**:

### Passo 1: No seu computador local
Envie as alterações para o GitHub:
```bash
git add .
git commit -m "feat: descrição da alteração"
git push origin develop   # ou a branch que estiver usando
```

### Passo 2: No terminal da VPS
Conecte-se via SSH e entre no diretório do projeto:
```bash
cd /caminho/para/GiroRapido
git pull
```

### Passo 3: Reconstruir apenas o que mudou
O Docker Compose reconstrói apenas o container especificado com zero impacto no banco (`postgres`) e no cache (`redis`):

#### 🔹 Se você alterou apenas o Frontend (telas, CSS, componentes):
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d --build frontend
```

#### 🔹 Se você alterou apenas o Backend (APIs, regras, migrations):
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d --build backend
```

#### 🔹 Se você alterou apenas o Worker (GiroEngineJob, cálculo de métricas):
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d --build worker
```

#### 🔹 Se você alterou Backend e Frontend juntos:
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d --build backend frontend
```

#### 🔹 Se você alterou o Scraper / Verificador de Status:
Como o scraper roda sob demanda (não fica ativo o tempo todo como daemon), basta rebuildar a imagem dele:
```bash
docker compose -f infrastructure/docker-compose.prod.yml build scraper
```

#### 🔹 Se quiser atualizar tudo de uma vez:
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d --build
```

---

### 💡 Dica Rápida: Script de Deploy Automatizado (`deploy.sh`)

Para não precisar digitar os comandos longos do compose toda vez, você pode usar o script de deploy na raiz do projeto:

```bash
# Atualizações de código / rebuild:
./deploy.sh frontend        # Atualizar apenas o frontend
./deploy.sh backend         # Atualizar apenas o backend
./deploy.sh worker          # Atualizar worker
./deploy.sh scraper         # Rebuildar imagem do scraper
./deploy.sh all             # Atualizar tudo de uma vez

# Execução de rotinas sob demanda (em segundo plano):
./deploy.sh run-scraper     # Inicia o scraper em background (pode fechar o terminal)
./deploy.sh logs-scraper    # Acompanha logs do scraper ao vivo
./deploy.sh run-checker     # Inicia o verificador em background (pode fechar o terminal)
./deploy.sh logs-checker    # Acompanha logs do verificador ao vivo
```

---

## 5. Rotinas de Coleta e Verificação de Anúncios

Diferente do Backend e do Worker (que ficam ligados 24 horas por dia), o **Scraper** e o **Verificador de Status** são processos sob demanda: executam a tarefa e terminam. Por isso o serviço `scraper` fica no profile `scraper` e não sobe no `up`.

> ⚠️ **Importante sobre Execução em Segundo Plano (Background):**
> A coleta e a verificação processam milhares de anúncios e podem levar de minutos a horas. Se rodar em primeiro plano (foreground), ao fechar o terminal ou se a conexão SSH cair, o processo é abortado.
> **Rode sempre em segundo plano** para poder fechar o terminal/SSH com segurança e consultar os logs a qualquer momento.

---

### Opção 1: Via script `./deploy.sh` (Recomendado)

O script gerencia a inicialização desacoplada e o acompanhamento dos logs automaticamente:

```bash
# 🕷️ 1. Coleta de Novos Anúncios (Scraper)
./deploy.sh run-scraper       # Inicia em segundo plano (pode fechar o terminal)
./deploy.sh logs-scraper      # Abre o stream de logs ao vivo (Ctrl+C sai sem parar o scraper)

# 🔍 2. Verificador de Status (Checa anúncios vendidos)
./deploy.sh run-checker       # Inicia em segundo plano (pode fechar o terminal)
./deploy.sh logs-checker      # Abre o stream de logs ao vivo (Ctrl+C sai sem parar o verificador)

# 📅 3. Enriquecedor de Datas (Data de Publicação Original)
./deploy.sh run-enricher      # Inicia em segundo plano (pode fechar o terminal)
./deploy.sh logs-enricher     # Abre o stream de logs ao vivo (Ctrl+C sai sem parar o enriquecedor)

# 🛒 4. Particulares da OLX (leia o aviso sobre os termos de uso abaixo)
./deploy.sh run-olx-busca     # Busca os anúncios dos alvos da semana, em segundo plano
./deploy.sh run-olx-verifica  # Confere pela URL se os anúncios seguem no ar, em segundo plano
./deploy.sh logs-olx          # Abre o stream de logs da rotina da OLX (Ctrl+C sai sem parar a rotina)

# 💡 Dica: Se quiser rodar na tela (em primeiro plano) para testar rapidamente:
./deploy.sh run-scraper --fg
./deploy.sh run-checker --fg
./deploy.sh run-enricher --fg
./deploy.sh run-olx-busca --fg
./deploy.sh run-olx-verifica --fg
```

> ⚠️ **Particulares da OLX:** não coloque estas rotinas em produção antes da decisão sobre os termos de uso da OLX (a coleta depende de rotacionar IP para passar do Cloudflare). A busca só roda se `private_targets` tiver a lista da semana atual (o worker a gera na segunda às 05:00, `OLX_TARGETS_CRON`); fora disso, ela encerra com log, sem publicar nada.

#### 💡 Ciclo de Coleta e Resiliência da Data de Publicação (`published_at`)

* **1. Coleta por Fatia (Tempo Real):** Ao finalizar a listagem de cada faixa de preço (ex: R$ 100k a 105k), o scraper dispara imediatamente a busca dos detalhes em paralelo para obter a data original de publicação (`CreatedDate`).
* **2. Resiliência a Falhas (403 / Timeout):** Se o proxy ou WAF bloquear a consulta de detalhe após as tentativas, **a varredura não é interrompida**. O carro é salvo com `published_at = null` para garantir que nenhum anúncio seja perdido.
* **3. Repescagem Automática:** No final de todas as fatias de preço, o scraper reune todos os anúncios que ficaram sem data e executa uma rodada automática de repescagem.
* **4. Enriquecedor em Background (`date-enricher`):** Se ainda restarem anúncios com data nula no banco de dados, o comando `./deploy.sh run-enricher` consulta diretamente o PostgreSQL (`WHERE published_at IS NULL AND status = 'ACTIVE'`) e preenche as datas pendentes de forma suave e contínua.

---

### Opção 2: Via comandos diretos do Docker Compose

Caso prefira executar diretamente via Docker:

#### 🕷️ 1. Coleta de Anúncios (Scraper)
```bash
# Iniciar em segundo plano com nome fixo para monitoramento:
docker rm -f girorapido-scraper 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-scraper scraper

# Acompanhar os logs a qualquer momento:
docker logs -f girorapido-scraper
# (Pressione Ctrl+C para sair dos logs; o scraper continua rodando no servidor)

# Parar/cancelar a execução se necessário:
docker rm -f girorapido-scraper
```

#### 🔍 2. Verificador de Status (Anúncios Vendidos)
```bash
# Iniciar em segundo plano com nome fixo (PODE FECHAR O TERMINAL / SSH):
docker rm -f girorapido-checker 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-checker scraper dist/checker/index.js

# Acompanhar os logs a qualquer momento:
docker logs -f girorapido-checker
# (Pressione Ctrl+C para sair dos logs; o verificador continua rodando no servidor)

# Parar/cancelar a execução se necessário:
docker rm -f girorapido-checker
```

#### 📅 3. Enriquecedor de Datas (Data de Publicação Original)
```bash
# Iniciar em segundo plano com nome fixo:
docker rm -f girorapido-enricher 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-enricher scraper dist/enricher/index.js

# Acompanhar os logs a qualquer momento:
docker logs -f girorapido-enricher

# Parar/cancelar a execução se necessário:
docker rm -f girorapido-enricher
```

#### 🧪 4. Modo Simulação (DRY RUN — não publica no Redis)
```bash
# Scraper em simulação (segundo plano):
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-scraper-dry -e DRY_RUN=true scraper
docker logs -f girorapido-scraper-dry

# Verificador em simulação (segundo plano):
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-checker-dry -e DRY_RUN=true scraper dist/checker/index.js
docker logs -f girorapido-checker-dry
```

#### 🛒 5. Particulares da OLX (Busca e Verificação)

Antes de rodar, veja o aviso sobre os termos de uso na Opção 1.

```bash
# BUSCA — iniciar em segundo plano com nome fixo (PODE FECHAR O TERMINAL / SSH):
docker rm -f girorapido-olx-busca 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-olx-busca scraper dist/olx/busca.js

# Acompanhar os logs a qualquer momento:
docker logs -f girorapido-olx-busca
# (Pressione Ctrl+C para sair dos logs; a busca continua rodando no servidor)

# Parar/cancelar a execução se necessário:
docker rm -f girorapido-olx-busca
```

```bash
# VERIFICAÇÃO — iniciar em segundo plano com nome fixo (PODE FECHAR O TERMINAL / SSH):
docker rm -f girorapido-olx-verifica 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-olx-verifica scraper dist/olx/verifica.js

# Acompanhar os logs a qualquer momento:
docker logs -f girorapido-olx-verifica
# (Pressione Ctrl+C para sair dos logs; a verificação continua rodando no servidor)

# Parar/cancelar a execução se necessário:
docker rm -f girorapido-olx-verifica
```

```bash
# Modo simulação (DRY RUN — não publica no Redis, mas faz as requisições à OLX):
docker rm -f girorapido-olx-busca-dry 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-olx-busca-dry -e DRY_RUN=true scraper dist/olx/busca.js
docker logs -f girorapido-olx-busca-dry

docker rm -f girorapido-olx-verifica-dry 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-olx-verifica-dry -e DRY_RUN=true scraper dist/olx/verifica.js
docker logs -f girorapido-olx-verifica-dry
```

---

## 6. Agendamento Automático via Cron

```bash
crontab -e
```

Substitua `/caminho/para/GiroRapido` pelo caminho real:

```cron
# ── GiroRápido: Rotinas Periódicas de Mercado ─────────────────

# 1. Coletar novos anúncios a cada 6 horas
0 */6 * * * cd /caminho/para/GiroRapido && docker compose -f infrastructure/docker-compose.prod.yml run --rm scraper >> scraper.log 2>&1

# 2. Verificar anúncios vendidos diariamente às 03:00
0 3 * * * cd /caminho/para/GiroRapido && docker compose -f infrastructure/docker-compose.prod.yml run --rm scraper dist/checker/index.js >> checker.log 2>&1

# 3. Enriquecer datas de publicação pendentes (WHERE published_at IS NULL) diariamente às 04:00
0 4 * * * cd /caminho/para/GiroRapido && docker compose -f infrastructure/docker-compose.prod.yml run --rm scraper dist/enricher/index.js >> enricher.log 2>&1
```

### Particulares da OLX (oportunidades de compra)

> **Não ligue estes crons antes da decisão sobre os termos de uso da OLX** (a coleta depende de rotacionar IP para passar do Cloudflare). Sem eles, a aba de oportunidades fica vazia: nada é inventado.

A ordem importa. O worker escolhe os alvos na segunda às 05:00 (`OLX_TARGETS_CRON`); o scraper só busca se a lista for da semana atual; o preço FIPE é calculado todo dia às 07:00 (`OLX_PRICING_CRON`).

```cron
# 4. Busca semanal de particulares na OLX (segunda 06:00, depois do worker escolher os alvos)
0 6 * * 1 cd /caminho/para/GiroRapido && ./deploy.sh run-olx-busca --fg >> olx-busca.log 2>&1

# 5. Verificar os anúncios de particular pela URL a cada 2 dias (06:00)
0 6 */2 * * cd /caminho/para/GiroRapido && ./deploy.sh run-olx-verifica --fg >> olx-verifica.log 2>&1
```

Custo de proxy estimado: até ~0,33 GB por mês por UF (a busca semanal baixa ~1,6 MB por alvo; a verificação lê só o status). Defina as UFs em `OLX_UFS` (worker) e o teto de requisições em `OLX_MAX_REQUISICOES` (scraper).


---

## 7. Verificação de Saúde e Diagnóstico

```bash
# Status e saúde dos containers
docker compose -f infrastructure/docker-compose.prod.yml ps

# Logs
docker compose -f infrastructure/docker-compose.prod.yml logs -f --tail 100 backend
docker compose -f infrastructure/docker-compose.prod.yml logs -f --tail 100 worker

# Saúde da API
curl -i http://localhost:8080/auth/health

# Mensagens na fila
docker compose -f infrastructure/docker-compose.prod.yml exec redis redis-cli XLEN girorapido:events

# Últimos anúncios
docker compose -f infrastructure/docker-compose.prod.yml exec postgres psql -U postgres -d girorapido_db -c "
SELECT external_id, portal, normalized_model, price, status, first_seen_at, last_seen_at
FROM listings
ORDER BY first_seen_at DESC LIMIT 5;
"
```

---

## 8. Configuração de Domínio e HTTPS (Opcional)

Se você já possui um domínio apontado para o IP do seu servidor (ex: `app.seudominio.com.br`), recomendamos utilizar o **Nginx** no host como Proxy Reverso com certificado SSL gratuito via **Certbot (Let's Encrypt)**.

O Nginx do host vai ocupar as portas 80/443, então o container do frontend precisa sair da 80. Em `infrastructure/docker-compose.prod.yml`, troque o mapeamento do serviço `frontend` e recrie o container:

```yaml
  frontend:
    ports:
      - "127.0.0.1:8081:80"
```
```bash
docker compose -f infrastructure/docker-compose.prod.yml up -d frontend
```

O Nginx do container já faz o proxy de `/auth`, `/billing`, `/ranking` e `/swagger-ui` para o backend; o do host só precisa repassar tudo para ele. Mantenha o `X-Forwarded-For` na configuração abaixo: o backend usa esse cabeçalho para limitar o início de checkout por IP. Se houver outro proxy na frente (Cloudflare, load balancer), configure `real_ip_header` no Nginx do host, senão todos os usuários caem na mesma cota.

### Instalar Nginx e Certbot no Host:
```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
```

### Criar configuração do domínio (`/etc/nginx/sites-available/girorapido`):
```nginx
server {
    server_name app.seudominio.com.br;

    # Frontend + API (o Nginx do container roteia /auth, /billing, /ranking e /swagger-ui para o backend)
    location / {
        proxy_pass http://127.0.0.1:8081;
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

## 9. Resolução de Problemas (Troubleshooting)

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
  Ou altere o mapeamento de porta do serviço em `infrastructure/docker-compose.prod.yml`.

### 3. O Worker não processa anúncios
- **Verificação:** Verifique se o Redis está online e se o consumer group foi registrado:
  ```bash
  docker compose -f infrastructure/docker-compose.prod.yml logs --tail 50 worker
  docker compose -f infrastructure/docker-compose.prod.yml exec redis redis-cli XINFO GROUPS girorapido:events
  ```

### 4. Backend não fica `healthy` (worker e frontend não sobem)
- **Verificação:** `docker compose -f infrastructure/docker-compose.prod.yml logs --tail 100 backend`
- `Validate failed: Migrations have failed validation` / `checksum mismatch`: uma migration já aplicada foi editada. Restaure o arquivo original e coloque a mudança numa nova `V{n}__*.sql`.
- `Schema-validation: missing column/table`: migration nova não foi aplicada ou a entidade JPA diverge do schema.

### 5. Anúncios não são salvos como vendidos
- **Verificação:** Rode o verificador de status e confira os logs:
  ```bash
  # Em segundo plano (recomendado na VPS — pode fechar o terminal):
  ./deploy.sh run-checker
  ./deploy.sh logs-checker

  # Ou diretamente via Docker Compose em segundo plano (-d):
  docker rm -f girorapido-checker 2>/dev/null || true
  docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-checker scraper dist/checker/index.js
  docker logs -f girorapido-checker
  ```
  Certifique-se de que há anúncios com status `ACTIVE` no banco de dados para serem testados.

---

**GiroRápido — Inteligência de Liquidez Automotiva**
