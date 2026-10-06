# 🚗 GiroRápido — Scraper & Verificador de Status dos Anúncios

Este módulo contém as ferramentas de coleta e monitoramento de anúncios de veículos (Webmotors) do **GiroRápido**. Ele é responsável por duas rotinas independentes:

1. **Scraper de Coleta (`main.ts`)**: Coleta anúncios em massa da Webmotors com data de publicação e publica cada um como `listing.observed` no Redis Stream (envelope v1, payload = `ScrapedVehicle` completo) para o Worker ingerir.
2. **Verificador Ativo de Status (`src/checker`)**: Lê os anúncios `ACTIVE` no banco, testa se continuam no ar e publica `listing.alive` / `listing.removed` no mesmo stream. **Não escreve no banco**: quem grava `listings` é o Worker.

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
docker compose -f infrastructure/docker-compose.yml run --rm -e DRY_RUN=true scraper dist/checker/index.js
```

### 3. Modo Real (publica eventos no Redis Stream)
```bash
docker compose -f infrastructure/docker-compose.yml run --rm scraper dist/checker/index.js
```

---

## 🧠 O Que Acontece por Baixo dos Panos?

```mermaid
flowchart LR
    A["PostgreSQL\n(SELECT status = 'ACTIVE')"] --> B["Verificador de Status\n(got-scraping)"]
    B --> C{Webmotors Detail API}
    C -->|HTTP 200| D["listing.alive\n(worker atualiza last_seen_at)"]
    C -->|"HTTP 404 ou Redirect\n(confirmado na 2ª requisição)"| E["listing.removed\n(worker marca SOLD)"]
    C -->|HTTP 403 / 5xx / Timeout| F["Nada publicado\n(proteção contra falsos positivos)"]
```

### Passo a passo:
1. **Busca no Banco:** O script conecta via `pg` e faz:
   ```sql
   SELECT id, external_id, portal, original_url FROM listings WHERE status = 'ACTIVE' AND original_url IS NOT NULL;
   ```
2. **Resolução da URL:** A URL pública (`/comprar/...`) é convertida internamente para o endpoint canônico da Webmotors (`/api/detail/car/...`).
   - *Por que isso é feito?* A página pública HTML da Webmotors é uma Single Page Application (SPA) que retorna HTTP 200 estático mesmo para carros removidos. A API de detalhe é o endpoint real que responde `200` se o carro existe ou `404` se ele já foi vendido.
3. **Classificação do Status:**
   - **`HTTP 200`**: O anúncio continua no ar → publica `listing.alive`; o worker atualiza o heartbeat (`last_seen_at`) e reativa o anúncio se ele estava como vendido.
   - **`HTTP 404 / 410` ou Redirecionamento**: Antes de concluir, o checker repete a requisição após alguns segundos. Confirmado → publica `listing.removed`; o worker marca `status = 'SOLD'` com `sold_at` = momento da verificação.
   - **`HTTP 403 / 429 / 5xx` ou timeouts**: Falhas de proxy ou bloqueios temporários. Nada é publicado, para evitar falsos positivos.
4. **Publicação:** os eventos de cada lote vão para o stream em um único pipeline (`XADD`).
5. **Relatório no Console:** Ao final, o terminal exibe um resumo com total de checagens, confirmados ativos, marcados como vendidos e eventuais erros.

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
