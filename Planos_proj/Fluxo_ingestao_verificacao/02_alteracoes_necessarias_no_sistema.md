# Especificação Técnica: Alterações Necessárias no Sistema (GiroRápido)

Este documento detalha **o que já existe no sistema** e **quais alterações/novos componentes precisam ser desenvolvidos no Backend (.NET), n8n e Apify** para suportar a arquitetura completa de Ingestão e Validação.

---

## 🔍 1. Auditoria do Estado Atual do Sistema

| Componente | Recurso / Endpoint | Status Atual | Observação |
| :--- | :--- | :--- | :--- |
| **Backend API** | `POST /api/v1/ingest/listings` | ✅ **Existe** | Recebe lotes de novos anúncios (`IngestListingsCommand`). |
| **Backend API** | `GET /api/v1/buylist/recommendations` | ✅ **Existe** | Retorna o ranking de giro dos 20 carros quentes por DDD. |
| **Backend API** | `GET /api/v1/vehicles/search` | ✅ **Existe** | Busca reativa de veículos por marca e modelo. |
| **Backend API** | `GET /api/v1/ingest/active-listings` | ❌ **NÃO EXISTE** | **Necessário criar**: Busca as URLs/IDs ativas para validação. |
| **Backend API** | `POST /api/v1/ingest/status-updates` | ❌ **NÃO EXISTE** | **Necessário criar**: Recebe resultado do Apify (404/200) e dá baixa. |
| **Frontend UI** | Dashboard & Filtros | ✅ **Existe** | Interface reativa pronta e conectada via `api.ts`. |
| **Apify Actor** | Scraper de Busca Webmotors | ✅ **Testado e Homologado** | Actor funcional em `src/main.js` com `gotScraping`. |
| **Apify Actor** | Validador de Anúncios | ✅ **Testado e Homologado** | Actor funcional em `src/main.js` com `@crawlee/cheerio`. |

---

## 🛠️ 2. Alterações Necessárias no Backend (.NET C#)

Para fechar o ciclo de validação e recálculo de vendas, os seguintes componentes precisam ser criados no projeto `GiroRapido.Application` e `GiroRapido.Api`:

### A. Novo Endpoint: `GET /api/v1/ingest/active-listings`
- **Controller:** `IngestionController.cs`
- **Propósito:** Retornar para o n8n a lista de anúncios com status `Active` gravados no banco de dados para a região selecionada.
- **Parâmetros Query:** `regionDDD` (int), `limit` (int, default: 2000), `sourcePortal` (string, default: "Webmotors").
- **CQRS Query:** `GetActiveListingsQuery` & `GetActiveListingsQueryHandler`.
- **Estrutura de Retorno (DTO):**
  ```json
  [
    {
      "externalId": "71923436",
      "sourcePortal": "Webmotors",
      "url": "https://www.webmotors.com.br/comprar/porsche/macan/.../71923436"
    }
  ]
  ```

---

### B. Novo Endpoint: `POST /api/v1/ingest/status-updates`
- **Controller:** `IngestionController.cs`
- **Propósito:** Receber o resultado do Apify Validador vindo do n8n e atualizar o status das ofertas no banco de dados.
- **CQRS Command:** `UpdateListingsStatusCommand` & `UpdateListingsStatusCommandHandler`.
- **Payload Esperado:**
  ```json
  {
    "updates": [
      {
        "externalId": "71923436",
        "sourcePortal": "Webmotors",
        "isAlive": true,
        "statusCode": 200
      },
      {
        "externalId": "75253157",
        "sourcePortal": "Webmotors",
        "isAlive": false,
        "statusCode": 404
      }
    ]
  }
  ```
- **Regra de Negócio no Handler:**
  1. Se `isAlive == false` ou `statusCode == 404`:
     - Altera a entidade `DealerListing.Status` de `Active` para **`Removed`**.
     - Define `RemovedAt = DateTime.UtcNow`.
     - Calcula `TimeToSellDays = (RemovedAt - FirstSeenAt).TotalDays`.
  2. Se `isAlive == true`:
     - Atualiza `LastSeenAt = DateTime.UtcNow`.

---

### C. Serviço/Command de Recálculo de Métricas: `RecalculateGiroMetricsCommand`
- **Propósito:** Após o encerramento do processo de validação, recalcular as métricas consolidadas por `VehicleModelId` e `RegionDDD` na tabela `GiroMetric`:
  - **`ActiveSupplyCount`** = Quantidade de anúncios `Active` daquele modelo na região.
  - **`SalesVolume30d`** = Quantidade de anúncios que mudaram para `Removed` nos últimos 30 dias na região.
  - **`TimeToSellDays`** = Média do tempo de pátio dos veículos vendidos nos últimos 30 dias.
  - **`GiroScore`** = Re-execução da fórmula matemática ponderada.

---

## 🔄 3. Workflows a Serem Criados no n8n

Dois fluxos isolados no n8n precisam ser configurados:

1. **Workflow 1: `GiroRapido_Discovery_Webmotors`**
   - Trigger: `Cron` (diário às 01:00 AM).
   - HTTP Node: Dispara o Actor `giro-webmotors-scraper` no Apify via `POST /v2/acts/SEU_ACTOR/run-sync-get-dataset-items`.
   - Code/Split Node: Divide a resposta em sublotes de 500 itens.
   - HTTP Node: Dispara `POST /api/v1/ingest/listings` na API .NET com o header `X-Api-Key`.

2. **Workflow 2: `GiroRapido_Validator_Webmotors`**
   - Trigger: `Cron` (diário às 03:00 AM).
   - HTTP Node: Dispara `GET /api/v1/ingest/active-listings?regionDDD=11` na API .NET para pegar as URLs a checar.
   - HTTP Node: Dispara o Actor `giro-validador-anuncios` no Apify via `POST /v2/acts/SEU_VALIDADOR/run-sync-get-dataset-items` enviando as URLs.
   - HTTP Node: Recebe os status e dispara `POST /api/v1/ingest/status-updates` na API .NET.

---

## 📌 4. Resumo do Plano de Ação

1. ✅ **Apify Actors:** Concluídos e validados no console Apify.
2. 🔲 **Backend API .NET:** Implementar a query `GetActiveListingsQuery` e o command `UpdateListingsStatusCommand` em `IngestionController.cs`.
3. 🔲 **n8n Workflows:** Criar os 2 fluxos de orquestração no n8n conectando o Apify e a API .NET.
