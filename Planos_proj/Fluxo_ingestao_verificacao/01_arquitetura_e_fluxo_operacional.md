# Arquitetura e Fluxo Operacional: Ingestão e Validação Diária (GiroRápido)

Este documento especifica a arquitetura end-to-end do pipeline de inteligência de mercado do **GiroRápido**, cobrindo o fluxo de captura de novos anúncios (Descoberta) e a verificação contínua de status (Validação de Prova de Vida/Vendas).

---

## 🏗️ 1. Visão Geral da Arquitetura Operacional

```
                                  ┌──────────────────────────────────────────────┐
                                  │           CRON DIÁRIO NO N8N                 │
                                  └──────────────────────────────────────────────┘
                                          │                              │
                    01:00 AM              │                              │ 03:00 AM
           ┌──────────────────────────────┘                              └──────────────────────────────┐
           ▼                                                                                            ▼
┌──────────────────────────────────────────┐                                                ┌──────────────────────────────────────────┐
│ FLUXO 1: DESCOBERTA (NOVOS ANÚNCIOS)     │                                                │ FLUXO 2: VALIDADOR (PROVA DE VIDA)       │
└──────────────────────────────────────────┘                                                └──────────────────────────────────────────┘
           │                                                                                            │
  1. n8n chama Apify Scraper                                                                   1. n8n busca URLs ativas da API .NET
  2. Apify devolve 1.000 novos anúncios                                                        2. n8n envia URLs para Apify Validador
  3. n8n divide em lotes (500 por lote)                                                        3. Apify devolve status (200 OK vs 404)
  4. Dispara `POST /api/v1/ingest/listings`                                                    4. n8n avisa API .NET dos 404s (Vendidos)
           │                                                                                            │
           └──────────────────────────────────────┬─────────────────────────────────────────────────────┘
                                                  ▼
                                    ┌────────────────────────────┐
                                    │    API C# .NET + BANCO     │
                                    │  [ GiroScore & Métricas ]  │
                                    └────────────────────────────┘
                                                  │
                                                  ▼
                                    ┌────────────────────────────┐
                                    │   FRONTEND (DASHBOARD)     │
                                    │  [ Ranking de Giro Real ]  │
                                    └────────────────────────────┘
```

---

## 🟢 2. Fluxo 1: Descoberta de Novos Anúncios (Discovery Pipeline)

- **Frequência de Execução:** Diariamente às **01:00 AM** (Horário de baixo tráfego).
- **Orquestrador:** n8n Workflow.

### Passo a Passo:
1. **Trigger (Cron):** O n8n inicia a execução programada.
2. **Execução no Apify:** O n8n faz um disparo HTTP `POST` para a API do Apify iniciando o Actor `giro-webmotors-scraper` com os parâmetros de busca:
   ```json
   {
     "state": "SP",
     "maxPrice": 80000,
     "maxItems": 1000,
     "onlyPJ": true,
     "displayOrder": 2
   }
   ```
3. **Coleta em Lote:** O Actor do Apify consulta a busca da Webmotors via proxy residencial no Brasil e extrai o lote de anúncios mais recentes.
4. **Filtro de Loteamento (Split in Batches):** O n8n recebe o array JSON contendo os anúncios e divide em sublotes de **500 itens**.
5. **Envio para a API .NET:** Para cada sublote, o n8n envia uma requisição `POST /api/v1/ingest/listings`.
6. **Processamento do Backend C#:**
   - **Anúncio Novo:** Cria a entidade `DealerListing` com `FirstSeenAt = UTC_NOW`, `LastSeenAt = UTC_NOW` e `Status = Active`.
   - **Anúncio Existente:** Atualiza o campo `LastSeenAt = UTC_NOW`.

---

## 🟡 3. Fluxo 2: Validação de Anúncios Ativos (Status Validator / Prova de Vida)

- **Frequência de Execução:** Diariamente às **03:00 AM** (2 horas após a Descoberta).
- **Orquestrador:** n8n Workflow.

### Passo a Passo:
1. **Trigger (Cron):** O n8n inicia a rotina de validação.
2. **Busca de URLs em Monitoramento:** O n8n consome o endpoint `GET /api/v1/ingest/active-listings?regionDDD=11` para resgatar a lista de anúncios com status `Active` cadastrados no banco de dados.
3. **Execução no Apify Validador:** O n8n envia o array de URLs/IDs para o Actor `giro-validador-anuncios` no Apify:
   ```json
   {
     "urls": [
       "https://www.webmotors.com.br/comprar/fiat/argo/.../72236613",
       "https://www.webmotors.com.br/comprar/smart/fortwo/.../75253157"
     ]
   }
   ```
4. **Verificação de Status HTTP:** O Apify valida cada anúncio com proxy residencial e retorna o status compilado:
   ```json
   [
     { "externalId": "72236613", "noAr": true, "statusCode": 200 },
     { "externalId": "75253157", "noAr": false, "statusCode": 404 }
   ]
   ```
5. **Baixa de Estoque e Cálculo de Venda (API .NET):**
   - O n8n faz um `POST /api/v1/ingest/status-updates` informando os resultados.
   - Para os itens com `noAr = false` (HTTP 404), o backend altera o status de `Active` para **`Removed` (Vendido)** e registra `RemovedAt = UTC_NOW`.
   - O backend calcula o **Tempo de Pátio Real (TTS)**:
     $$\text{TimeToSellDays} = \text{RemovedAt} - \text{FirstSeenAt}$$
   - O backend recalcula o **GiroScore**, **Vendas 30d** e **Estoque Concorrente** da região.

---

## ⚡ 4. Dimensionamento e Regras de Loteamento (Scale Guidelines)

| Operação | Tamanho Recomendado do Lote | Método / Endpoint | Tempo Médio |
| :--- | :--- | :--- | :--- |
| **Ingestão de Novos** | 500 a 1.000 anúncios por disparo | `POST /api/v1/ingest/listings` | ~200ms por lote |
| **Validação Apify** | 1.000 a 2.500 URLs por execução | Apify Actor Sync Run | ~30s a 60s por execução |
| **Atualização de Status** | 500 itens por disparo | `POST /api/v1/ingest/status-updates` | ~150ms por lote |
