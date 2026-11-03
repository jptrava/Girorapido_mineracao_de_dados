# 🚗 GiroRápido — Scraper & Verificador de Status dos Anúncios

Este módulo contém as ferramentas de coleta e monitoramento de anúncios de veículos (Webmotors) do **GiroRápido**. Ele é responsável por três rotinas:

1. **Scraper de Coleta (`main.ts`)**: Coleta anúncios em massa fatiados por preço com data original de publicação (`CreatedDate`), com resiliência a 403 (fallback `publishedAt = null`) e repescagem automática ao final.
2. **Verificador Ativo de Status (`src/checker`)**: Lê os anúncios `ACTIVE` no banco, testa se continuam no ar e publica `listing.alive` / `listing.removed` no Redis Stream.
3. **Enriquecedor de Datas em Background (`src/enricher`)**: Consulta anúncios no PostgreSQL que ficaram com `published_at IS NULL` e realiza backfill contínuo de forma suave sem travar ou interromper coletas.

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

## 🧠 O Que Acontece por Baixo dos Panos?

```mermaid
flowchart LR
    S["Scraper de Coleta\n(varredura de fatias)"] -->|"1. listing.observed"| R[("Redis Stream\ngirorapido:events")]
    S -->|"2. SADD (TTL 24h)"| SW[("Redis SET\ngirorapido:sweep:webmotors:seen")]
    A["PostgreSQL\n(SELECT status = 'ACTIVE')"] --> B["Verificador de Status\n(Filtra IDs do Sweep)"]
    SW -.->|"Pula anúncios já vistos\nnas últimas 24h"| B
    B -->|"Apenas ausentes da varredura"| C{Webmotors Detail API}
    C -->|HTTP 200| D["listing.alive\n(worker atualiza last_seen_at)"]
    C -->|"HTTP 404 ou Redirect\n(confirmado na 2ª requisição)"| E["listing.removed\n(worker marca SOLD)"]
    C -->|HTTP 403 / 5xx / Timeout| F["Nada publicado\n(proteção contra falsos positivos)"]
```

### Interação entre Scraper e Verificador (Otimização de Sweep)
Para evitar dezenas de milhares de requisições desnecessárias, o **Scraper** e o **Verificador** compartilham um conjunto no Redis (`girorapido:sweep:webmotors:seen`, implementado em `src/output/sweep.ts`):

1. **Durante a Coleta (Scraper):**
   - Ao iniciar uma varredura do zero (`completedSet.size === 0`), o scraper limpa o conjunto de sweep anterior (`resetSweep`).
   - A cada fatia coletada, além de publicar `listing.observed` no Redis Stream (que cria anúncios novos como `ACTIVE` ou atualiza `last_seen_at` no banco via worker), o scraper grava os `externalId` vistos na chave `girorapido:sweep:webmotors:seen` com **TTL de 24 horas** (`saveSweepIds`).
2. **Durante a Checagem (Verificador):**
   - O verificador busca todos os anúncios `ACTIVE` no PostgreSQL, mas **pula todos os IDs que estão em `girorapido:sweep:webmotors:seen`**.
   - **Por que pular anúncios novos ou vistos na varredura?** Se o anúncio acabou de aparecer nas páginas de busca do scraper nas últimas 24h, já sabemos que ele está no ar (e seu `last_seen_at` já foi renovado pelo evento `listing.observed`).
   - Assim, o verificador **só testa a URL individual dos anúncios que estavam `ACTIVE` no banco, mas sumiram da listagem do scraper** (possíveis vendas, remoções ou anúncios fora das faixas coletadas).
   - Um anúncio novo coletado hoje só será testado pelo verificador numa rodada futura em que ele **deixar de aparecer** na varredura do scraper (ou após o TTL de 24h do sweep expirar).

> **Ordem recomendada de execução:** Sempre rode o **Verificador de Status após o término da varredura do Scraper**. Dessa forma, o conjunto `girorapido:sweep:webmotors:seen` estará completo e o verificador fará requisições apenas para os anúncios que realmente desapareceram da busca.

### Passo a passo do Verificador:
1. **Busca no Banco:** O script conecta via `pg` e faz:
   ```sql
   SELECT id, external_id, portal, original_url FROM listings WHERE status = 'ACTIVE' AND original_url IS NOT NULL ORDER BY last_seen_at ASC;
   ```
2. **Filtro pelo Sweep (24h):** Carrega `girorapido:sweep:webmotors:seen` do Redis e descarta da fila de checagem por URL (`toCheck`) os anúncios já vistos pelo scraper nas últimas 24h.
3. **Resolução da URL:** Para os anúncios restantes (`toCheck`), a URL pública (`/comprar/...`) é convertida internamente para o endpoint canônico da Webmotors (`/api/detail/car/...`).
   - *Por que isso é feito?* A página pública HTML da Webmotors é uma Single Page Application (SPA) que retorna HTTP 200 estático mesmo para carros removidos. A API de detalhe é o endpoint real que responde `200` se o carro existe ou `404` se ele já foi vendido.
4. **Classificação do Status:**
   - **`HTTP 200`**: O anúncio continua no ar → publica `listing.alive`; o worker atualiza o heartbeat (`last_seen_at`) e reativa o anúncio se ele estava como vendido.
   - **`HTTP 404 / 410` ou Redirecionamento**: Antes de concluir, o checker repete a requisição após alguns segundos. Confirmado → publica `listing.removed`; o worker marca `status = 'SOLD'` com `sold_at` = momento da verificação.
   - **`HTTP 403 / 429 / 5xx` ou timeouts**: Falhas de proxy ou bloqueios temporários. Nada é publicado, para evitar falsos positivos.
5. **Publicação em Blocos:** Os eventos `listing.alive` e `listing.removed` são acumulados e publicados no Redis Stream em lotes de **100 eventos** (`PUBLISH_BLOCK_SIZE = 100`), com um flush final para o restante ao encerrar.
6. **Relatório no Console:** Ao final, o terminal exibe um resumo onde:
   - `Total Verificados` corresponde ao total de anúncios `ACTIVE` lidos do PostgreSQL (`total`).
   - A soma de `Confirmados Ativos + Marcados como SOLD + Erros / Bloqueios` corresponde ao total efetivamente testado por URL (`toCheck.length`), isto é, descontando os anúncios pulados por já terem sido vistos no sweep das últimas 24h.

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
