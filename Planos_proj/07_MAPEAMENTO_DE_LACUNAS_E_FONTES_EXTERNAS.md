# Mapeamento de Lacunas, Dados Mockados e Fontes de Dados Externas

> **Objetivo deste Documento:** Mapear todas as métricas do GiroRápido, identificando o que já é **dado real de scraping**, o que está **estimado/mockado** aguardando APIs externas (DETRAN, SENATRAN, IBGE) e **como cada lacuna será preenchida** quando as fontes forem contratadas ou descobertas.

---

## 1. Resumo das Métricas do Dashboard e Suas Origens

| Métrica no Dashboard | Origem Atual do Dado | Status | Como Funciona Hoje | Como Funcionará com a Fonte Real |
| :--- | :--- | :--- | :--- | :--- |
| **Estoque Ativo da Concorrência** | Scraping (OLX, Webmotors, Mobiauto) | 🟢 **100% REAL** | O n8n raspa os anúncios ativos no DDD e salva no banco através da API .NET. | Mantém o scraping de portais (fonte primária inalcançável por APIs governamentais). |
| **Tempo de Pátio (Time-to-Sell)** | Tracking de Anúncios no Worker | 🟢 **100% REAL** | O `ListingsIngestionWorker` calcula a diferença entre a primeira aparição ($T_{start}$) e a remoção ($T_{end}$). | Mantém o tracking algorítmico do GiroRápido. |
| **Preço FIPE de Referência** | API Pública (Parallelum FIPE) | 🟡 **Fase 5** | Atualmente usa o campo `fipeCode` do DTO ou valor aproximado. | Conexão com a API REST gratuita `parallelum.com.br/fipe/api/v1` para puxar o valor oficial do mês. |
| **Volume de Saída / Vendas** | Algoritmo de Remoção de Anúncios | 🟢/🟡 **Híbrido** | Considera anúncios desativados nos portais com mais de 24h de veiculação. | Será cruzado com a contagem mensal de transferências do **SENATRAN / DETRAN**. |
| **Frota Circulante da Região (DDD/Cidade)** | Estimativa / Tabela de Referência | 🔴 **MOCKADO** | Utiliza uma tabela de proporção demográfica por DDD. | Substituído pela API/CSV oficial do **SENATRAN / IBGE Cidades** por município/marca/modelo. |

---

## 2. Detalhamento das Lacunas e Como Preenchê-las

### 🔴 Lacuna 1: Frota Circulante (SENATRAN / DETRAN / IBGE)
- **Onde é usada:** No cálculo do `GiroScore` para medir a demanda represada do município.
- **Estado Atual (Mock):** A interface `IFleetProvider` retorna um número estimado proporcional à população do DDD.
- **Quando você encontrar a fonte (ex: API Serpro, Base dos Dados, CSV SENATRAN):**
  1. Criamos a classe `SenatranFleetClient : IFleetProvider` na camada `GiroRapido.Infrastructure`.
  2. Registramos em `DependencyInjection.cs`:
     ```csharp
     // Substitui o mock pela implementação real:
     services.AddScoped<IFleetProvider, SenatranFleetClient>();
     ```
  3. **Impacto:** Zero linhas de alteração na regra de negócio ou no Dashboard.

---

### 🟡 Lacuna 2: Preço FIPE e Desconto sobre a Tabela
- **Onde é usada:** No card de comparação de preço do anúncio vs. FIPE e no filtro de pechinchas.
- **Estado Atual:** O campo `FipeCode` é recebido do n8n, mas o preço FIPE ainda não é consultado em tempo real.
- **Como preencher na Fase 5:**
  1. Conectar a API REST gratuita do Parallelum (`https://parallelum.com.br/fipe/api/v1/carros/marcas`).
  2. O serviço `FipeApiClient` buscará a média de mercado do mês e atualizará a entidade `VehicleModel`.

---

### 🟢 Métrica Real 3: Saída / Vendas da Concorrência
- **Onde é usada:** No gráfico de vazão de estoque da cidade.
- **Como funciona:**
  1. Quando um lojista remove um anúncio de um portal (ex: Webmotors), o worker detecta a ausência do anúncio por 3 ciclos e marca como `Status = Sold`.
  2. Se a remoção for após 24 horas, contabilizamos +1 saída para aquele modelo no DDD.
  3. **Melhoria Futura:** Se você conseguir dados mensais do DETRAN (emplacamentos/transferências), o sistema fará a calibração dessa taxa de saída com o total de veículos transferidos na cidade.

---

## 3. Diagrama da Arquitetura de Isolamento (Plug-and-Play)

As regras de negócio do GiroRápido **nunca dependem diretamente** das fontes externas. Elas dependem de **Interfaces**:

```mermaid
graph TD
    UI[Dashboard Frontend] --> API[API REST GiroRápido]
    API --> Application[GiroRapido.Application / Handlers]
    
    subgraph Interfaces de Abstração
        Application --> IFleet[IFleetProvider]
        Application --> IFipe[IFipeProvider]
        Application --> IQueue[IRedisQueueService]
    end

    subgraph Infraestrutura Modulável
        IFleet -.-> |Hoje: Mock| MockFleet[MockFleetProvider]
        IFleet -.-> |Futuro: Real| RealSenatran[SenatranApiClient / DETRAN API]
        
        IFipe -.-> |Fase 5| ParallelumFipe[Parallelum FIPE API]
        IQueue --> Redis[Redis Stream + Worker]
    end
```

---

## 4. O que você precisa providenciar no futuro?

1. **API da FIPE:** Nenhuma ação necessária pelo usuário (usaremos a API gratuita Parallelum na Fase 5).
2. **Dados do DETRAN / SENATRAN:** Quando encontrar acesso (seja API do Serpro, scraping do site do Detran estadual, ou arquivos CSV mensais do governo), basta nos passar a estrutura/documentação que plujamos no contrato `IFleetProvider`.
