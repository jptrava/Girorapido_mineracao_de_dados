# 📊 Guia de Onboarding & Tarefas: Desenvolvedor de Dados / BI

Bem-vindo ao time do **GiroRápido**!
Seu foco principal no projeto é garantir a **integridade dos dados**, **população e testes do banco**, e a **auditoria das fórmulas de inteligência de mercado** (GiroScore, Time-to-Sell e Buy List).

---

## 🧭 1. Visão Geral do Pipeline de Dados

O GiroRápido transforma anúncios de veículos raspados da web em inteligência acionável para lojistas:

```mermaid
flowchart LR
    A[Scraping / n8n] -->|JSON Bruto| B[POST /api/v1/ingest/listings]
    B -->|Fila| C[Redis Stream]
    C -->|Background Worker| D[Normalização & Limpeza C#]
    D -->|Persistência| E[(PostgreSQL)]
    E -->|Giro Engine| F[Cálculo GiroScore & Métricas]
    F -->|API /buylist| G[Dashboard React / UI]
```

### Arquivos-Chave do Projeto para você estudar:
1. **Entrada de Anúncios (Ingestão):**
   * DTO com os campos recebidos: [`GiroRapido.Application/Ingestion/Commands/IngestListings/IngestListingItemDto.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Application/Ingestion/Commands/IngestListings/IngestListingItemDto.cs)
   * Processamento e Ingestão: [`GiroRapido.Application/Ingestion/Commands/IngestListings/IngestListingsCommandHandler.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Application/Ingestion/Commands/IngestListings/IngestListingsCommandHandler.cs)
2. **Motor de Métricas & BI:**
   * Cálculo do GiroScore: [`GiroRapido.Application/GiroMetrics/Queries/CalculateGiroScore/CalculateGiroScoreQueryHandler.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Application/GiroMetrics/Queries/CalculateGiroScore/CalculateGiroScoreQueryHandler.cs)
   * Recomendações de Compra (Buy List): [`GiroRapido.Application/GiroMetrics/Queries/GetBuyListRecommendations/GetBuyListRecommendationsQueryHandler.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Application/GiroMetrics/Queries/GetBuyListRecommendations/GetBuyListRecommendationsQueryHandler.cs)
   * Métricas Gerais: [`GiroRapido.Application/GiroMetrics/Queries/GetGiroMetrics/GetGiroMetricsQueryHandler.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Application/GiroMetrics/Queries/GetGiroMetrics/GetGiroMetricsQueryHandler.cs)
3. **Entidades do Domínio & Banco:**
   * Entidade de Anúncios: [`GiroRapido.Domain/Entities/DealerListing.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Domain/Entities/DealerListing.cs)
   * Entidade de Modelos FIPE: [`GiroRapido.Domain/Entities/VehicleModel.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Domain/Entities/VehicleModel.cs)
   * Contexto do Banco: [`GiroRapido.Infrastructure/Persistence/GiroDbContext.cs`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/GiroRapido/GiroRapido.Infrastructure/Persistence/GiroDbContext.cs)
4. **Visualização no Dashboard:**
   * Componente do Dashboard: [`frontend/src/pages/Dashboard.tsx`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/frontend/src/pages/Dashboard.tsx)
   * Chamadas de API do Frontend: [`frontend/src/services/api.ts`](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/frontend/src/services/api.ts)

---

## 🛠️ 2. Como Subir o Ambiente de Dados Local

### Passo 1: Subir o PostgreSQL & Redis
Na raiz do projeto, execute:
```bash
docker compose up postgres redis -d
```
* O PostgreSQL estará disponível em `localhost:5432` (Usuário: `postgres`, Senha: `postgres`, Banco: `girorapido_db`).

### Passo 2: Executar as Migrations do EF Core
No diretório da solução C# (`GiroRapido/`):
```bash
dotnet ef database update --project GiroRapido.Infrastructure --startup-project GiroRapido.Api
```

### Passo 3: Rodar a API .NET
```bash
dotnet run --project GiroRapido.Api
```
* A API subirá por padrão em `http://localhost:5000` (ou `https://localhost:5001`). Acesse o Swagger em `http://localhost:5000/swagger` para explorar os endpoints.

### Passo 4: Rodar o Frontend
No diretório `frontend/`:
```bash
npm install
npm run dev
```
* O frontend estará acessível em `http://localhost:5173`.
* *Dica:* Para o frontend consumir os dados reais do seu banco em vez dos mocks, certifique-se de que a API está rodando e que `VITE_USE_MOCK_DATA=false` no arquivo `.env` do frontend.

---

## 📋 3. Backlog de Tarefas Práticas (Tasks para Execução)

### 📌 Card DADOS-01: Script de Seed e Carga Realista de Dados
* **Objetivo:** Criar um mecanismo confiável para popular o banco com dados de teste realistas.
* **Tarefas:**
  1. Popular a tabela `VehicleModels` com os 10 modelos mais vendidos do Brasil (ex: Chevrolet Onix, Hyundai HB20, Fiat Strada, VW Polo, Jeep Compass, Toyota Corolla, etc.).
  2. Inserir na tabela `DealerListings` pelo menos 100 a 200 anúncios distribuídos entre **DDD 11 (SP Capital/Grande SP)** e outros DDDs.
  3. Simular veículos com diferentes comportamentos temporais:
     * **Veículos Vendidos Rápido:** `FirstSeenAt` há 15 dias e `LastSeenAt` / `IsActive = false` (venda em ~12 dias).
     * **Veículos Encalhados:** `FirstSeenAt` há 75 dias e ainda `IsActive = true`.
     * **Veículos Novos no Estoque:** `FirstSeenAt` há 2 dias.
* **Critério de Aceite:** Executar a query de cálculo de métricas (`/api/v1/buylist/recommendations?regionDDD=11`) e receber a lista de veículos ordenada pelo Score com métricas consistentes.

---

### 📌 Card DADOS-02: Auditoria Matemática do GiroScore e Métricas de Pátio
* **Objetivo:** Analisar criticamente as regras de cálculo em `CalculateGiroScoreQueryHandler.cs` e `TimeToSellCalculatorService.cs`.
* **Fórmula Atual do GiroScore:**
  $$\text{Score} = \text{SalesScore}(0\text{-}40) + \text{SpeedScore}(0\text{-}48) + \text{FleetScore}(0\text{-}20)$$
  * **SalesScore:** `Min(40, volumeVendas30d * 20)`
  * **SpeedScore:** `Max(0, (60 - tempoMedioPatioDias) * 0.8)`
  * **FleetScore:** `Min(20, frotaRegional / 250)`
  * **Classificações:** $\ge 75 \rightarrow \text{HOT\_BUY}$, $\ge 50 \rightarrow \text{GOOD\_GIRO}$, $< 50 \rightarrow \text{SLOW\_GIRO}$.
* **Tarefas:**
  1. Testar cenários extremos (ex: volume de vendas muito alto, modelo raro com 1 venda em 2 dias, etc.).
  2. Verificar se o cálculo de desvio padrão ou mediana de tempo de pátio evita distorções causadas por outliers (anúncios esquecidos no portal).
  3. Documentar sugestões de aprimoramento nos pesos e novos fatores (ex: spread FIPE x Preço de Anúncio).
* **Critério de Aceite:** Entregar um documento curto (ou PR) propondo melhorias ou validando os parâmetros matemáticos do algoritmo.

---

### 📌 Card DADOS-03: Validação dos Indicadores do Dashboard no Frontend
* **Objetivo:** Validar a apresentação dos dados na interface gráfica.
* **Tarefas:**
  1. Abrir o Dashboard em `http://localhost:5173` conectado à API local.
  2. Filtrar por região (DDD 11, DDD 19, etc.).
  3. Inspecionar os cards de KPI (Preço Médio, Tempo Médio de Pátio, Veículo Mais Rápido, Liquidez Média).
  4. Confirmar se a ordenação da **Buy List** prioriza corretamente os veículos com maior liquidez e menor risco para o lojista.
* **Critério de Aceite:** Todas as métricas exibidas no dashboard correspondem exatamente ao resultado calculado no banco de dados, sem discrepâncias de tipos ou formatação.
