# Diagnóstico Técnico e Especificação de Implementação: Scraper Webmotors v2

**Projeto:** Giro Rápido  
**Módulo:** `apps/scraper`  
**Data da Revisão Técnica:** 24 de Outubro de 2026  
**Status:** Análise Concluída & Validada em Tempo Real / Pronto para Desenvolvimento  
**Destinatário:** Desenvolvedor Responsável pela Implementação  

---

## 1. Objetivo do Negócio e Contexto

O objetivo principal do scraper é coletar **100% dos anúncios de veículos usados anunciados por PJ (lojas e concessionárias) até R$ 170.000 em São Paulo**, sem deixar nenhum anúncio de fora e no menor tempo possível.
* Volume estimado no catálogo: **~110.000 veículos**.
* Durante a execução anterior, o scraper parou prematuramente por volta de **R$ 105.000**, deixando de coletar milhares de carros e reportando volumes inconsistentes.

Este documento consolida a investigação técnica, os testes práticos realizados diretamente contra a API da Webmotors e o passo a passo exato do que deve ser corrigido no código.

---

## 2. Diagnóstico Técnico: As Causas Raízes dos Problemas

### 2.1. O Bug do Parâmetro de Preço Mínimo (`precode` vs `precodesde`)

* **O que acontecia:**
  No arquivo `apps/scraper/src/api/listing-api.ts` (linhas 42-44), o scraper montava o parâmetro de preço mínimo como:
  ```typescript
  innerUrl += `&precodesde=${minPrice}`;
  ```
* **O problema real:**
  A API interna da Webmotors **ignora completamente** o parâmetro `precodesde`. O parâmetro aceito pela plataforma é **`precode`**.
* **O impacto no fatiamento:**
  Ao tentar buscar a faixa de `R$ 80.001 a R$ 85.000`, a API ignorava o valor `80001` e considerava a busca como **`R$ 0 até R$ 85.000`**.
  * Em vez de retornar ~4.300 carros daquela fatia específica, a Webmotors retornava **33.630 carros** (todo o catálogo acumulado desde R$ 0).
  * Como a Webmotors possui trava de paginação profunda no Elasticsearch (`max_result_window = 10.000`, página ~212 a 47 itens/página), o scraper parava de receber dados no carro número 9.964.
  * **Consequência:** Mais de 23.000 anúncios eram sumariamente ignorados nessa fatia, e 76% dos anúncios coletados eram repetidos (carros de 20k a 70k que já haviam sido coletados nas fatias anteriores).

#### Prova Técnica Executada em Tempo Real (Validação via Proxy Thordata)
Executamos requisições diretamente na API oficial (`https://www.webmotors.com.br/api/search/car`):

| Teste | Query Enviada no Parâmetro `url` | `Count` Retornado | Faixa de Preços dos Carros Devolvidos |
| :--- | :--- | :--- | :--- |
| **Com `precode` (Correto)** | `precode=80001&precoate=85000` | **4.373** | **R$ 81.990 a R$ 83.690** (100% estrito na fatia) |
| **Sem `precode` / `precodesde`** | `precoate=85000` | **33.630** | **R$ 29.900 a R$ 75.390** (mistura desde os mais baratos) |

> **Conclusão:** A Webmotors **suporta sim** filtro de preço mínimo. A simples correção de `precodesde` para `precode` garante que fatias de R$ 2.500 a R$ 5.000 tenham apenas entre 1.000 e 6.000 anúncios, ficando confortavelmente abaixo da trava de 10k e permitindo varrer 100% dos carros.

---

### 2.2. O Interrompimento Prematuro em ~R$ 105.000

* **Causa no Código:**
  Em `apps/scraper/src/api/listing-api.ts` (linhas 169-172):
  ```typescript
  if (page === 1) {
    log.error(`Falha na página 1 da fatia [${slice.id}]`, { error: err.message });
    throw error;
  }
  ```
* Quando uma fatia sofria 3 falhas seguidas na página 1 (devido a instabilidade momentânea do proxy ou WAF), o erro subia para o `catch` principal de `apps/scraper/src/scraper/scraper.ts`, **abortando todo o restante da varredura** e matando o processo em vez de simplesmente registrar a fatia como pendente e seguir em frente.

---

### 2.3. Gargalos de Concorrência e Bloqueios 403 (Thordata Proxy)

1. **IP Diferente vs Detecção de Bot:**
   * Testes com o proxy Thordata comprovaram que a rotação entrega de fato IPs residenciais brasileiros distintos a cada chamada.
   * Contudo, a Webmotors aplica bloqueio WAF/Cloudflare (HTTP 403) baseado em fingerprint TLS e comportamento de rajada, não apenas rate-limit de IP simples.
2. **Bloqueio em Lote com `Promise.all`:**
   * O código atual agrupa requisições em lotes estáticos (ex: 12 simultâneas).
   * Se 11 requisições respondem em 300ms, mas 1 única requisição toma 403 e gasta 3 retries com timeout e backoff (~60s a 90s), **todas as outras 11 vagas do pool ficam ociosas esperando**.
   * Isso derruba o throughput médio para míseras ~2,9 requisições por segundo.
3. **Delay Ineficaz:**
   * O parâmetro `detailDelayMs` roda apenas **entre lotes**, e não como um limitador de vazão contínuo.

---

### 2.4. Desperdício de Requisições no Checker e Busca de `published_at`

* O scraper consultava a API de detalhe (`/api/detail/car/...`) individualmente para coletar `published_at` (CreatedDate) e depois o checker consultava novamente **os mesmos 27.000 anúncios ativos um a um**.
* **Regra de Negócio Chave:** Se um anúncio veio na listagem da Webmotors hoje, **ele está ativo com 100% de certeza**. Não faz sentido fazer requisição de detalhe para verificar se ele ainda existe. Apenas carros sumidos da listagem precisam ser checados (404 = vendido).

---

## 3. Especificação do Que o Desenvolvedor Precisa Fazer

Abaixo estão as tarefas ordenadas por prioridade técnica para execução imediata.

---

### Tarefa 1: Corrigir o Parâmetro de Preço Mínimo no `listing-api.ts`

**Arquivo:** `apps/scraper/src/api/listing-api.ts`  
**O que fazer:** Substituir `precodesde` por `precode` na montagem da `innerUrl`.

```typescript
// Localize as linhas 42-44 em buildSearchParams():
if (minPrice !== null && minPrice !== undefined && minPrice > 0) {
  innerUrl += `&precode=${minPrice}`; // <-- CORREÇÃO: era precodesde
}
```

---

### Tarefa 2: Evitar Aborto Global se a Página 1 Falhar

**Arquivo:** `apps/scraper/src/api/listing-api.ts`  
**O que fazer:** Não lançar `throw error` se a página 1 falhar. Em vez de abortar o processo inteiro, registrar a fatia com erro e retornar array vazio para que o orquestrador continue as fatias subsequentes e tente repescar as pendentes depois.

```typescript
// Em fetchAllListingsForSlice():
if (page === 1) {
  log.warn(`Fatia [${slice.id}] falhou na página 1 após retries. Pulando fatia para não abortar varredura global.`);
  return []; // Retorna vazio em vez de dar throw error
}
```

---

### Tarefa 3: Ativar a Bisseção Recursiva de Fatias (`subdivideSlice`)

**Arquivo:** `apps/scraper/src/scraper/scraper.ts`  
**O que fazer:** O método `subdivideSlice` já existe em `apps/scraper/src/api/price-partitioner.ts`, mas nunca era chamado. Antes de iniciar a paginação de uma fatia:
1. Faça uma consulta leve do total de carros com `fetchSliceCount(config, slice.minPrice, slice.maxPrice)`.
2. Se `totalCount > 9000`:
   * Chame `const [sliceA, sliceB] = subdivideSlice(slice)`.
   * Insira `sliceA` e `sliceB` na fila de fatias pendentes e não execute a fatia original grande.
   * Dessa forma, nenhuma fatia jamais ultrapassará o teto de 10.000 itens da Webmotors.

---

### Tarefa 4: Otimização da Fila de Concorrência (Fim dos Lotes com `Promise.all`)

**Arquivo:** `apps/scraper/src/api/detail-api.ts` e `apps/scraper/src/checker/index.ts`  
**O que fazer:**
* Substituir o loop de fatiamento manual `for (let i = 0; i < items.length; i += concurrency)` baseado em `Promise.all` por uma fila de concorrência fluida (utilizando `p-limit` ou worker pool assíncrono).
* **Benefício:** Assim que uma requisição termina, a próxima da fila inicia imediatamente no slot livre, eliminando o tempo ocioso causado por requisições lentas ou retries.

---

### Tarefa 5: Gerenciamento de Sessão Sticky no Proxy Thordata

**Arquivo:** `apps/scraper/src/api/webmotors-client.ts`  
**O que fazer:**
* Em vez de trocar cegamente de IP a cada tentativa de retry (o que gera 403 por falta de contexto de sessão), utilizar **sessões sticky** com identificador por worker:
  `http://td-customer-MGsuD0idhw0p-country-BR-sessid-worker_{ID}-sesstime-15:<SENHA>@pvi50px8.na.thordata.net:9999`
* O IP permanece fixo durante a navegação normal daquele worker.
* Se e somente se o worker receber HTTP 403 persistente, rotaciona-se o `sessid` daquele worker para gerar um novo IP limpo.

---

### Tarefa 6: Otimização Estratégica do Diff com Banco (Economia de 90% de Requests)

**Arquitetura do Fluxo:**
```
  1. LISTAGEM COMPLETA DA WEBMOTORS (Fatias de R$ 2.500)
     └── Resultado: Lista de todos os UniqueId ativos hoje
                         │
                         ▼
  2. DIFF INTELIGENTE COM O BANCO DE DADOS
     ├─ ID está no banco E veio na listagem?
     │  └──> STATUS: ATIVO (ZERO requisições de detalhe!)
     │
     ├─ ID veio na listagem MAS NÃO está no banco?
     │  └──> ANÚNCIO NOVO: Busca /api/detail/car/ para pegar published_at (CreatedDate).
     │
     └─ ID estava ativo no banco MAS NÃO veio na listagem?
        └──> POSSÍVEL VENDA: Enfileira para o Checker confirmar URL (404 = vendido).
```

---

## 4. Configuração Recomendada de Entrada (`input.json`)

**Arquivo:** `apps/scraper/input.json`

```json
{
  "state": "SP",
  "minPrice": 0,
  "maxPrice": 170000,
  "maxItems": null,
  "sellerType": "PJ",
  "displayOrder": 1,
  "priceSliceStep": 2500,
  "autoSubdivideOverLimit": true,
  "fetchDetailForPublishedAt": true,
  "detailConcurrency": 10,
  "detailDelayMs": 100,
  "redisUrl": "redis://localhost:6379",
  "redisStreamKey": "girorapido:events",
  "proxyUrls": []
}
```

* `priceSliceStep: 2500`: Fatias de R$ 2.500 garantem que fatias densas (como entre R$ 50k e R$ 90k) tenham em torno de 2.000 a 4.500 carros, sempre dentro da janela segura de paginação da Webmotors.
* `autoSubdivideOverLimit: true`: Caso atípico de alguma fatia superar 9.000 itens, ela se auto-subdivide automaticamente ao meio.

---

## 5. Checklist de Validação para o Desenvolvedor

- [ ] Alterar `precodesde` para `precode` em `buildSearchParams` (`apps/scraper/src/api/listing-api.ts`).
- [ ] Rodar teste unitário/manual com `precode=80001&precoate=85000` e verificar se `Count` retorna ~4.300 (e não ~33.000).
- [ ] Proteger a falha na página 1 para não abortar a varredura inteira.
- [ ] Ativar a chamada de `subdivideSlice` quando a contagem da fatia for maior que 9.000.
- [ ] Trocar `Promise.all` em lotes fechados por fila concorrente fluida.
- [ ] Rodar varredura de teste com `--from-price 80000 --to-price 85000` e verificar logs de veículos coletados sem repetição indevida.
