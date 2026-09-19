# 🚗 GiroRápido — Scraper & Verificador de Status dos Anúncios

Este módulo contém as ferramentas de coleta e monitoramento de anúncios de veículos (Webmotors) do **GiroRápido**. Ele é responsável por duas rotinas independentes:

1. **Scraper de Coleta (`main.ts`)**: Coleta anúncios em massa da Webmotors com data de publicação e publica no Redis Stream para o Worker ingerir.
2. **Verificador Ativo de Status (`src/checker`)**: Consulta anúncios com status `ACTIVE` no banco de dados e testa se continuam no ar ou se foram vendidos/removidos, consolidando a métrica de **Time-to-Sell (dias em pátio)**.

---

## ⚡ Como Rodar o Verificador de Status

O verificador roda de forma 100% isolada. Basta ter o PostgreSQL rodando (ex: via Docker Compose na raiz do projeto).

### 1. Pré-requisito (Infraestrutura)
Certifique-se de que o Postgres está ativo:
```bash
# Na raiz do repositório:
docker compose -f infrastructure/docker-compose.yml up -d
```

### 2. Modo Simulação (Recomendado para testar)
Testa todas as URLs no portal **sem alterar nenhuma linha do banco de dados**:
```bash
cd apps/scraper
npm run check:dry
```

### 3. Modo Real (Produção / Gravação no Banco)
Testa as URLs e atualiza os status diretamente no PostgreSQL:
```bash
cd apps/scraper
npm run check:status
```

---

## 🧠 O Que Acontece por Baixo dos Panos?

```mermaid
flowchart LR
    A["PostgreSQL\n(SELECT status = 'ACTIVE')"] --> B["Verificador de Status\n(got-scraping)"]
    B --> C{Webmotors Detail API}
    C -->|HTTP 200| D["Mantém ACTIVE\nAtualiza last_seen_at = NOW()"]
    C -->|HTTP 404 ou Redirect| E["Marca como SOLD\nDefine sold_at = NOW()"]
    C -->|HTTP 403 / 5xx / Timeout| F["Ignora\n(Proteção contra falsos positivos)"]
```

### Passo a passo:
1. **Busca no Banco:** O script conecta via `pg` e faz:
   ```sql
   SELECT id, external_id, portal, original_url FROM listings WHERE status = 'ACTIVE' AND original_url IS NOT NULL;
   ```
2. **Resolução da URL:** A URL pública (`/comprar/...`) é convertida internamente para o endpoint canônico da Webmotors (`/api/detail/car/...`).
   - *Por que isso é feito?* A página pública HTML da Webmotors é uma Single Page Application (SPA) que retorna HTTP 200 estático mesmo para carros removidos. A API de detalhe é o endpoint real que responde `200` se o carro existe ou `404` se ele já foi vendido.
3. **Classificação do Status:**
   - **`HTTP 200`**: O anúncio continua no ar. O banco atualiza apenas o heartbeat: `last_seen_at = NOW()`.
   - **`HTTP 404 / 410` ou Redirecionamento**: O anúncio saiu do ar / foi vendido. O banco atualiza: `status = 'SOLD'` e `sold_at = NOW()`.
   - **`HTTP 403 / 429 / 5xx` ou timeouts**: Falhas de proxy ou bloqueios temporários. O registro é mantido inalterado como `ACTIVE` para evitar falsos positivos.
4. **Relatório no Console:** Ao final, o terminal exibe um resumo com total de checagens, confirmados ativos, marcados como vendidos e eventuais erros.

---

## ⚙️ Variáveis de Ambiente (`.env`)

Você pode criar um arquivo `.env` dentro de `apps/scraper` (ou passar como variáveis de ambiente):

```env
# Conexão direta com PostgreSQL
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/girorapido_db

# Concorrência de requisições simultâneas (padrão: 5)
CHECKER_CONCURRENCY=5

# Intervalo entre lotes em milissegundos (padrão: 300)
CHECKER_DELAY_MS=300

# Limitar quantidade de anúncios para testes rápidos (opcional)
# CHECKER_LIMIT=10

# Proxies residenciais para contornar bloqueios (opcional)
# PROXY_URLS=http://user:pass@proxy1:port,http://user:pass@proxy2:port
```

---

## 🧪 Como Testar Manualmente no Banco

Para conferir o resultado das atualizações no PostgreSQL:

```bash
# Ver anúncios marcados como vendidos e o cálculo de dias em pátio:
docker exec -i girorapido-postgres psql -U postgres -d girorapido_db -c "
SELECT 
    external_id, 
    status, 
    first_seen_at, 
    sold_at, 
    (EXTRACT(EPOCH FROM (sold_at - first_seen_at)) / 86400)::numeric(10, 1) AS dias_no_patio 
FROM listings 
WHERE status = 'SOLD';
"
```
