# Walkthrough: Orquestrador em Lotes e Resiliência do Scraper (L-01 & L-02)

Concluímos a implementação das tarefas **L-01** (Orquestrador do Scraper em Lotes) e **L-02** (Garantia de 100% de `published_at` e Resiliência a 403) no `apps/scraper`.

---

## 🚀 Resumo das Implementações

### 1. Particionador de Fatias 100% Dinâmico (`src/api/price-partitioner.ts`)
* **Zero valores mocados ou engessados:** Lê diretamente `minPrice`, `maxPrice` e `priceSliceStep` do `input.json` (ou do Apify Input / flags CLI).
* Suporta qualquer faixa de preço (ex: `0` a `170.000`, `50.000` a `300.000`, etc.).
* Função de auto-subdivisão recursiva (`subdivideSlice`) para o caso de lotes que excedam 9.000 anúncios.
* Filtros dinâmicos flexíveis para execução parcial (`--from-price`, `--to-price`, `--single-slice`).

### 2. Paginação Segura e Parada Antecipada Inteligente (`src/api/listing-api.ts`)
* **Teto de 10k da Webmotors:** Se uma fatia contiver mais de 10.000 anúncios (ex: 11.000), o scraper coleta todos os veículos até o limite do Elasticsearch da Webmotors (~9.500 a 9.900 anúncios, na página 212) e **avança suavemente para o próximo lote sem quebrar nem abortar o processo**.
* **Parada Antecipada (*Early Exit*):** Se o scraper detectar que não há veículos restantes acima do preço atual até o teto máximo (`Count === 0`), ele encerra imediatamente, economizando tempo e requisições vazias.

### 3. Checkpoint Centralizado no Redis com Fallback Local (`src/output/checkpoint.ts`)
* Salva o progresso na chave `girorapido:scraper:checkpoint` no Redis (com arquivo de backup em `data/scraper-checkpoint.json`).
* Permite retomar execuções interrompidas exatamente da fatia pendente.
* Suporte à flag `--reset-checkpoint` para iniciar rodadas limpas.

### 4. Ciclo Fechado por Fatia (`src/scraper/scraper.ts`)
* O orquestrador agora executa cada fatia de ponta a ponta:
  $$\text{Listagem da Fatia} \longrightarrow \text{Detalhes dos novos (CreatedDate)} \longrightarrow \text{Publicação no Redis Stream} \longrightarrow \text{Atualização do Checkpoint}$$
* Mantém o consumo de memória controlado e entrega fluxo contínuo de eventos para o worker Java.

### 5. Resiliência Tor/Proxy e Sem Descarte de Anúncios (`src/api/webmotors-client.ts` e `detail-api.ts`)
* Retentativas com rotação de proxy/Tor e cooldown de 1.5s a 3.0s em caso de HTTP 403 / 429.
* Se um anúncio persistir com erro após 3 tentativas com novo IP, é registrado com `publishedAt: null`. O lote **não é abortado** e o anúncio **não é descartado**.
* **Repescagem Automática no Final da Varredura:** O próprio scraper roda uma repescagem automática ao final para os anúncios que ficaram sem data durante a rodada.

### 6. Job Assíncrono de Enriquecimento de Background (`src/enricher/`)
* Criado script autônomo `npm run enrich:dates` (e `enrich:dates:prod`).
* Consulta anúncios com `published_at IS NULL` no PostgreSQL usando o pool existente e publica eventos `listing.observed` para o worker Java efetuar o backfill via `listing.backfillPublishedAt()`.

---

## 🧪 Validação e Testes Realizados

1. **Compilação TypeScript (`npm run build`):**
   * Executado `tsc` compilando todos os novos arquivos para `dist/` com **0 erros de tipagem**.
2. **Testes Unitários de Particionamento e Checkpoint:**
   * Geração de fatias dinâmicas de 0 a 170k (29 fatias) e de 50k a 300k (13 fatias).
   * Validação da bisseção de fatias (`0-30k` $\rightarrow$ `0-15k` e `15.001-30k`).
   * Teste de persistência de checkpoint (escrita, leitura e reset).
   * Teste de conversão de URL pública para endpoint interno da API de detalhe.
   * Todos os testes passaram com sucesso (**100% passing**).
3. **Resolução de Compatibilidade HTTP/2:**
   * Identificado e corrigido detalhe com headers proibidos em HTTP/2 no cliente `got-scraping`.

---

## 💻 Comandos e Uso

```bash
# Execução padrão do orquestrador
npm run scrape

# Execução a partir de um preço específico
npm run scrape -- --from-price=50000 --to-price=120000

# Execução resetando o checkpoint anterior
npm run scrape -- --reset-checkpoint

# Execução em modo de teste (dry-run, sem publicar no Redis)
npm run scrape:dry

# Enriquecedor assíncrono de datas em background (opcional)
npm run enrich:dates -- --limit=100
```
