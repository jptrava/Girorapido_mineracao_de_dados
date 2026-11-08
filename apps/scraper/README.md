# 🚗 GiroRápido — Scraper & Verificador de Status dos Anúncios

Este módulo contém as ferramentas de coleta e monitoramento de anúncios de veículos (Webmotors e, para particulares, OLX) do **GiroRápido**. Ele é responsável por cinco rotinas:

1. **Scraper de Coleta (`main.ts`)**: Coleta anúncios em massa fatiados por preço com data original de publicação (`CreatedDate`), com resiliência a 403 (fallback `publishedAt = null`) e repescagem automática ao final.
2. **Verificador Ativo de Status (`src/checker`)**: Lê os anúncios `ACTIVE` no banco, testa se continuam no ar e publica `listing.alive` / `listing.removed` no Redis Stream.
3. **Enriquecedor de Datas em Background (`src/enricher`)**: Consulta anúncios no PostgreSQL que ficaram com `published_at IS NULL` e realiza backfill contínuo de forma suave sem travar ou interromper coletas.

4. **Busca de particulares na OLX (`src/olx/busca.ts`)**: Lê os alvos da semana (`private_targets`, top 30 modelo + ano por UF), busca cada um na OLX filtrando particular e publica `listing.observed` e `search.completed` (provider `olx`). Não varre o mercado: o custo cresce com a lista de alvos.
5. **Verificador dos particulares (`src/olx/verifica.ts`)**: Confere pela URL os anúncios `ACTIVE` de `private_listings` (só o status, sem baixar a página) e publica `listing.alive` / `listing.removed`.

Contrato do stream e regras aplicadas pelo Worker: [`docs/dados.md`](../../docs/dados.md), seções 2.4 e 2.8.

---

## ⚡ Como Rodar o Verificador de Status

Roda como serviço `scraper` do compose (profile `scraper`, execução única), lendo `apps/scraper/.env`. Na raiz do repositório:

### 1. Pré-requisito (Infraestrutura)
```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

### 2. Modo Simulação (Recomendado para testar)
Testa todas as URLs no portal **sem publicar nenhum evento**:
```bash
# Na VPS / Produção em segundo plano:
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-checker-dry -e DRY_RUN=true scraper dist/checker/index.js
docker logs -f girorapido-checker-dry

# Localmente (dev):
docker compose -f infrastructure/docker-compose.yml run --rm -e DRY_RUN=true scraper dist/checker/index.js
```

### 3. Modo Real (publica eventos no Redis Stream)

#### Na VPS / Produção em Segundo Plano (pode fechar o SSH):
```bash
# Opção 1: Via script de deploy (mais simples)
./deploy.sh run-checker
./deploy.sh logs-checker

# Opção 2: Via Docker Compose direto com flag -d
docker rm -f girorapido-checker 2>/dev/null || true
docker compose -f infrastructure/docker-compose.prod.yml run -d --name girorapido-checker scraper dist/checker/index.js
docker logs -f girorapido-checker
```

#### Em Primeiro Plano (dev / testes pontuais):
```bash
docker compose -f infrastructure/docker-compose.prod.yml run --rm scraper dist/checker/index.js
```

---

## 🛒 Particulares da OLX

```bash
# Busca semanal (só roda se o worker já escolheu os alvos da semana; --ignorar-semana libera teste manual)
npm run olx:busca:dry          # lista os anúncios por alvo, sem publicar
npm run olx:busca              # publica no Redis Stream
# Verificação (a cada 2 dias)
npm run olx:verifica:dry
npm run olx:verifica

# Na VPS
./deploy.sh run-olx-busca --fg
./deploy.sh run-olx-verifica --fg
./deploy.sh logs-olx
```

Variáveis (`OLX_MAX_REQUISICOES`, `OLX_MAX_TENTATIVAS`, `OLX_VERIFICA_*`...) em [`.env.example`](.env.example). Regras e medições: [`docs/dados.md`](../../docs/dados.md), Parte 6. `npm test` roda os testes do parser e da checagem por status.

---

## 🧠 O Que Acontece por Baixo dos Panos?

```mermaid
flowchart LR
    S["Scraper de Coleta\n(varredura de fatias)"] -->|"listing.observed"| R[("Redis Stream\ngirorapido:events")]
    R -->|"worker atualiza last_seen_at"| A
    A["PostgreSQL\n(SELECT status = 'ACTIVE')"] --> B["Verificador de Status\n(pula last_seen_at < 24h)"]
    B -->|"Apenas não vistos nas últimas 24h"| C{Webmotors Detail API}
    C -->|HTTP 200| D["listing.alive\n(worker atualiza last_seen_at)"]
    C -->|"HTTP 404 ou Redirect\n(confirmado na 2ª requisição)"| E["listing.removed\n(worker marca SOLD)"]
    C -->|HTTP 403 / 5xx / Timeout| F["Nada publicado\n(proteção contra falsos positivos)"]
```

### Interação entre Scraper e Verificador
Para evitar dezenas de milhares de requisições desnecessárias, o verificador **pula os anúncios com `last_seen_at` nas últimas 24 h**:

1. **Durante a Coleta (Scraper):** cada fatia publica `listing.observed` com `observedAt` = hora em que **aquela fatia** começou a ser coletada. O worker grava isso em `last_seen_at`. Usar a hora da fatia (e não o início da execução) importa porque uma varredura completa pode levar mais de um dia.
2. **Durante a Checagem (Verificador):** busca os anúncios `ACTIVE` no PostgreSQL e só abre a URL dos que **não** foram vistos nas últimas 24 h (por anúncio, pelo `last_seen_at` do banco). O resto já está confirmado no ar pela varredura ou por uma checagem anterior.

Scraper e verificador podem rodar ao mesmo tempo: conforme as fatias chegam ao banco, o verificador já passa a pular os anúncios recém-vistos.

> **Por que o `last_seen_at` precisa ser preciso:** a métrica de giro só aceita uma venda se a saída foi detectada até 108 h depois da última vez que o anúncio foi visto no ar (regra 4, `docs/dados.md` 1.5). Um `last_seen_at` atrasado faria vendas boas serem descartadas.

### Passo a passo do Verificador:
1. **Busca no Banco:** O script conecta via `pg` e faz:
   ```sql
   SELECT id, external_id, portal, original_url FROM listings WHERE status = 'ACTIVE' AND original_url IS NOT NULL ORDER BY last_seen_at ASC;
   ```
2. **Filtro dos vistos (24h):** descarta da fila de checagem por URL (`toCheck`) os anúncios com `last_seen_at` nas últimas 24 h.
3. **Resolução da URL:** Para os anúncios restantes (`toCheck`), a URL pública (`/comprar/...`) é convertida internamente para o endpoint canônico da Webmotors (`/api/detail/car/...`).
   - *Por que isso é feito?* A página pública HTML da Webmotors é uma Single Page Application (SPA) que retorna HTTP 200 estático mesmo para carros removidos. A API de detalhe é o endpoint real que responde `200` se o carro existe ou `404` se ele já foi vendido.
4. **Classificação do Status:**
   - **`HTTP 200`**: O anúncio continua no ar → publica `listing.alive`; o worker atualiza o heartbeat (`last_seen_at`) e reativa o anúncio se ele estava como vendido.
   - **`HTTP 404 / 410` ou Redirecionamento**: Antes de concluir, o checker repete a requisição após alguns segundos. Confirmado → publica `listing.removed`; o worker marca `status = 'SOLD'` com `sold_at` = momento da verificação.
   - **`HTTP 403 / 429 / 5xx` ou timeouts**: Falhas de proxy ou bloqueios temporários. Nada é publicado, para evitar falsos positivos.
5. **Repescagem dos erros:** ao terminar a passada principal, espera 2 minutos (para o proxy renovar as sessões) e testa **uma vez** de novo só os anúncios que deram erro. Quem continuar com erro fica para a próxima execução.
6. **Publicação em Blocos:** Os eventos `listing.alive` e `listing.removed` são acumulados e publicados no Redis Stream em lotes de **100 eventos** (`PUBLISH_BLOCK_SIZE = 100`), com um flush final para o restante ao encerrar.
7. **Relatório no Console:** Ao final, o terminal exibe um resumo onde:
   - `Total Ativos no Banco` = anúncios `ACTIVE` lidos do PostgreSQL; `Pulados (vistos 24h)` = os que não foram testados por URL.
   - `Confirmados Ativos + Marcados como SOLD + Erros / Bloqueios` = total testado por URL (`toCheck.length`). Os ativos e SOLD incluem os resolvidos na repescagem.
   - `Recuperados (repesc.)` = deram erro na 1ª passada e foram resolvidos na repescagem; `Erros / Bloqueios` = os que seguiram com erro.

---

## ⚙️ Variáveis de Ambiente (`.env`)

Copie `apps/scraper/.env.example` para `apps/scraper/.env`. O compose injeta o arquivo no container (o scraper não lê `.env` sozinho). Os hosts são os serviços do compose:

```env
REDIS_URL=redis://redis:6379
REDIS_STREAM_KEY=girorapido:events

# Connection string completa do PostgreSQL
DATABASE_URL=postgresql://postgres:postgres@postgres:5432/girorapido_db

CHECKER_CONCURRENCY=25
CHECKER_DELAY_MS=100
# CHECKER_LIMIT=10

# Proxies residenciais (opcional)
# PROXY_URLS=http://user:pass@proxy1:port,http://user:pass@proxy2:port
```

---

## 🧪 Como Testar Manualmente no Banco

Para conferir o resultado no PostgreSQL depois que o Worker processar os eventos:

```bash
# Ver anúncios marcados como vendidos e o cálculo de dias em pátio:
docker compose -f infrastructure/docker-compose.yml exec -T postgres psql -U postgres -d girorapido_db -c "
SELECT 
    external_id, 
    status, 
    first_seen_at, 
    sold_at, 
    (EXTRACT(EPOCH FROM (sold_at - COALESCE(published_at, first_seen_at))) / 86400)::numeric(10, 1) AS dias_no_patio 
FROM listings 
WHERE status = 'SOLD';
"
```
