# Análise Técnica e de Negócio: Ranking por Variantes (Modelo → Ano → Motor)

> **Substituído por [`docs/dados.md`](dados.md)** no que diz respeito ao grão das métricas: o ranking passa a ser por **modelo + ano** (motor fica como drill-down futuro), sem a tabela `model_variant_metrics` proposta aqui.
>
> **Status:** Proposta técnica aprovada  
> **Data:** 03/10/2026  
> **Módulos impactados:** `apps/scraper`, `apps/worker`, `apps/backend`, `apps/frontend`, banco de dados (`V2`)

---

## 1. Contexto e Problema de Negócio

No modelo atual do GiroRápido, o ranking de liquidez agrupa todos os anúncios e vendas estritamente pela chave `(normalized_model, location)` — por exemplo, **`CHEVROLET ONIX`** ou **`JEEP RENEGADE`** no estado de **`SP`**.

### Por que isso é insuficiente para o lojista?
Para um lojista tomar decisão de compra/repasse, o agrupamento genérico oculta a dinâmica real do mercado:
- Um **Jeep Renegade 1.8 Flex 2018** (aspirado, histórico de alto consumo e dias de pátio mais longos) possui liquidez e preço completamente distintos de um **Jeep Renegade 1.3 Turbo 2023** (T270, motor novo, giro muito mais rápido).
- Um **Chevrolet Onix 1.0 Aspirado 2019** compete em uma faixa de entrada (R$ 50k–60k), enquanto um **Onix 1.0 Turbo Premier 2023** atende outro público (R$ 85k–95k).
- Misturar essas versões em uma média única dilui o tempo médio de pátio (`avgDaysOnMarket`), confunde o preço médio e impede o lojista de saber **qual configuração exata ele deve comprar para o seu estoque**.

O lojista precisa saber com clareza: **qual carro, de qual ano e com qual motorização tem a maior saída na sua região**.

---

## 2. Diagnóstico dos Dados Reais (Evidências do Scraper)

Avaliamos os dados brutos reais coletados pelo scraper da Webmotors armazenados em `apps/scraper/data/`:

```
apps/scraper/data/2026-09-15T13-43-48_SP_5.json
apps/scraper/data/2026-09-16T15-00-08_SP_5.json
apps/scraper/data/2026-09-16T15-11-58_SP_5.json
apps/scraper/data/2026-09-17T12-24-10_SP_5.json
```

### Amostra de veículos reais coletados

| Marca | Modelo | Ano-Modelo | Motor (`^\d\.\d`) | Câmbio | Versão Bruta (`Specification.Version.Value`) |
|---|---|---|---|---|---|
| **JEEP** | COMPASS | 2023 | **1.3** | Automática | `1.3 T270 TURBO FLEX S AT6` |
| **JEEP** | COMPASS | 2022 | **1.3** | Automática | `1.3 T270 TURBO FLEX LONGITUDE AT6` |
| **FIAT** | TORO | 2025 | **1.3** | Automática | `1.3 TURBO 270 FLEX FREEDOM AT6` |
| **FIAT** | TORO | 2019 | **2.4** | Automática | `2.4 16V MULTIAIR FLEX VOLCANO AT9` |
| **VOLKSWAGEN** | POLO | 2025 | **1.0** | Automática | `1.0 170 TSI COMFORTLINE AUTOMÁTICO` |
| **VOLKSWAGEN** | NIVUS | 2024 | **1.0** | Automática | `1.0 200 TSI TOTAL FLEX COMFORTLINE AUTOMÁTICO` |
| **NISSAN** | KICKS | 2024 | **1.6** | Automática | `1.6 16V FLEXSTART SENSE XTRONIC` |
| **HONDA** | HR-V | 2021 | **1.8** | Automática | `1.8 16V FLEX EX 4P AUTOMÁTICO` |
| **HONDA** | ZR-V | 2024 | **2.0** | Automática | `2.0 i-VTEC GASOLINA TOURING CVT` |
| **MERCEDES-BENZ** | C 300 | 2017 | **2.0** | Automática | `2.0 CGI GASOLINA ANNIVERSARY EDITION 7G-TRONIC` |
| **RENAULT** | KARDIAN | 2025 | **1.0** | Automática | `1.0 TCE FLEX TECHNO EDC` |
| **RENAULT** | LOGAN | 2025 | **1.0** | Manual | `1.0 12V SCE FLEX ZEN MANUAL` |
| **HYUNDAI** | HB20S | 2024 | **1.0** | Automática | `1.0 TGDI FLEX PLATINUM AUTOMÁTICO` |

### Conclusões sobre a camada de dados brutos:
1. **Preenchimento total de ano e versão:** Em 100% dos anúncios reais analisados, `Specification.YearModel` e `Specification.Version.Value` estão presentes e válidos.
2. **Extração de motor confiável:** O texto da versão no Webmotors inicia de forma padronizada com a cilindrada do motor (ex.: `1.0`, `1.3`, `1.6`, `1.8`, `2.0`, `2.4`). A expressão regular `^(\d\.\d)` extrai a motorização com precisão direta.
3. **Vocabulário de câmbio:** O portal utiliza `"Automática"` e `"Manual"`.

---

## 3. Onde o Pipeline Atual Perde o Detalhe

Atualmente, o fluxo de dados opera da seguinte forma:

```mermaid
flowchart TD
    WM["Webmotors API"] -->|YearModel, Version, Transmission| SCRAPER["apps/scraper"]
    SCRAPER -->|"Redis Stream: girorapido:events (com version e vehicleYear)"| WORKER_INGEST["Worker: ListingsIngestionJob"]
    WORKER_INGEST -->|"Grava em public.listings (version, transmission, vehicle_year)"| DB_LISTINGS[("Tabela listings ✅")]
    
    DB_LISTINGS -->|"Leitura de anúncios ativos e vendidos em 30d"| GIRO_JOB["Worker: GiroEngineJob"]
    GIRO_JOB -->|"Agrupamento estrito por (normalized_model, location) ❌"| DB_METRICS[("Tabela model_market_metrics ⚠️")]
    
    DB_METRICS -->|"Chave PK: (normalized_model, location)"| BACKEND["apps/backend: /ranking"]
    BACKEND -->|"Exibe apenas Nome do Modelo"| FRONTEND["apps/frontend: RankingTable"]
```

### O gargalo identificado:
- **`listings` (tabela de anúncios):** Já possui os campos `version`, `transmission`, `vehicle_year` e `raw_model` salvos no banco desde o commit `a669166`.
- **`model_market_metrics` (read model agregado):** Possui chave primária composta apenas por `(normalized_model, location)`.
- **`GiroEngineJob`:** Agrupa tudo em um único acumulador por modelo canônico (`MetricKey(normalizedModel, location)`), descartando o ano e o motor no cálculo de liquidez.

---

## 4. Arquitetura da Solução Proposta

### 4.1 Granularidade e Hierarquia: Modelo → Ano → Motor

Ao dividir um modelo em variantes muito específicas, o volume de vendas de cada subgrupo diminui drasticamente. Se criássemos um ranking direto por "Versão Comercial Completa", teríamos centenas de linhas com apenas 1 venda cada, distorcendo o indicador de giro.

Portanto, a hierarquia definida é:

```
Nível 1: MODELO        (ex: JEEP COMPASS)               → Visão geral consolidada
   └── Nível 2: ANO         (ex: 2023)                  → Vendas e giro por safra/ano-modelo
          └── Nível 3: MOTOR (ex: 1.3 Turbo T270)       → Vendas e giro por motorização
```

- **O Ano tem maior peso que o Motor:** O ano-modelo é 100% preenchido e define a depreciação e a fipe de referência.
- **Tratamento de carros elétricos e sem cilindrada:** Veículos elétricos (ex.: BYD Dolphin) ou versões sem indicação de motor a combustão no início do texto continuam sendo contabilizados nos níveis **Modelo** e **Ano**, ficando classificados como `"Elétrico"` ou `"Não especificado"` no nível de motor.
- **Proteção contra amostra baixa (`LOW_SAMPLE_THRESHOLD = 3`):** Linhas com menos de 3 vendas confirmadas na janela móvel serão marcadas visualmente com uma tag de **"Amostra reduzida"**, evitando que uma única venda atípica em 2 dias posicione artificialmente uma versão no topo como "o carro que mais gira".

---

## 5. Plano de Implementação Técnico

### 5.1 Banco de Dados — Migration `V2__model_variant_metrics.sql`

Conforme a diretriz do repositório ([`DEV-DADOS.md`](file:///home/leonardodeoliveira/Tecnologia/GiroRapido/docs/DEV-DADOS.md)), a migration `V1__initial_schema.sql` não será alterada. Criaremos uma nova migration `V2`:

1. **Coluna `engine` em `listings`:**
   ```sql
   ALTER TABLE listings ADD COLUMN engine VARCHAR(20);
   CREATE INDEX idx_listings_model_year_engine ON listings (normalized_model, vehicle_year, engine, location, status);
   ```

2. **Nova tabela de métricas por variante (`model_variant_metrics`):**
   ```sql
   CREATE TABLE model_variant_metrics (
       normalized_model VARCHAR(255) NOT NULL,
       location VARCHAR(255) NOT NULL,
       vehicle_year INTEGER NOT NULL,
       engine VARCHAR(20) NOT NULL DEFAULT 'GERAL',
       
       average_days_on_lot_7d NUMERIC(10, 2),
       average_days_on_lot_30d NUMERIC(10, 2),
       active_listings_count INTEGER NOT NULL DEFAULT 0,
       sold_last_7_days INTEGER NOT NULL DEFAULT 0,
       sold_last_30_days INTEGER NOT NULL DEFAULT 0,
       ranking_score_7d NUMERIC(12, 4) NOT NULL DEFAULT 0,
       ranking_score_30d NUMERIC(12, 4) NOT NULL DEFAULT 0,
       avg_price NUMERIC(12, 2),
       updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,

       CONSTRAINT pk_model_variant_metrics PRIMARY KEY (normalized_model, location, vehicle_year, engine)
   );
   ```

### 5.2 Worker (`apps/worker`)

1. **Extração de Motor na Ingestão (`ListingsIngestionJob`):**
   - Ao receber o payload do Redis, aplicar regex de motor a partir do campo `version`.
   - Se encontrar `^(\d\.\d)`, grava ex: `"1.0"`, `"1.3"`, `"2.0"`. Caso contrário, define `"Elétrico"` ou `"N/I"`.
2. **Cálculo de Variantes no `GiroEngineJob`:**
   - Estender o job de métricas para acumular também na chave `VariantKey(normalizedModel, location, vehicleYear, engine)`.
   - Persistir em lote na tabela `model_variant_metrics`.

### 5.3 Backend API (`apps/backend`)

1. **Manter compatibilidade com `/ranking`:**
   - O endpoint principal continua rápido e estável, listando os modelos líderes da região.
2. **Novo endpoint de detalhamento de variantes:**
   - `GET /ranking/variants?region=SP&model=JEEP%20COMPASS`
   - Retorna a árvore hierárquica agregada por Ano e Motor com seus respectivos volumes, giro médio e preços.

### 5.4 Frontend (`apps/frontend`)

1. **Tabela expansível no Dashboard:**
   - Na lista do ranking, adicionar um controle expansível (chevron) na linha de cada modelo.
   - Ao expandir, exibe as linhas de anos e motores mais vendidos daquele modelo com seus respectivos dias de pátio e vendas.
   - Linhas com `sold_last_30_days < 3` recebem a tag sutil de "Amostra baixa".
2. **Modal de Detalhes (`DetailCard`):**
   - Já atualizado para exibir Ano, Versão e Câmbio de cada oferta concorrente individual.

### 5.5 Base de Teste e Mock Seed

- Atualizar o script de seed para usar exclusivamente o formato de texto real da Webmotors (ex.: versões longas em caixa alta, câmbio `"Automática"` e `"Manual"`).
- O seed fornecerá apenas os dados transacionais de anúncios em `listings`. As tabelas de métricas (`model_market_metrics` e `model_variant_metrics`) serão processadas pelo próprio Worker para garantir aderência ao fluxo de produção.

---

## 6. Resumo Executivo para Tomada de Decisão

| Pergunta | Resposta |
|---|---|
| **Os dados atuais do scraper suportam essa visão?** | **Sim.** O scraper já envia ano, versão e câmbio em todos os anúncios. |
| **O banco atual suporta?** | **A tabela `listings` sim**, mas a tabela de ranking precisa de uma migration `V2` para persistir o motor e a agregação por ano/motor. |
| **Podemos usar a versão comercial inteira na lista principal?** | **Não recomendável.** Versões longas geram micro-amostras de 1 ou 2 vendas, tornando o giro estatisticamente irreal. A hierarquia **Modelo → Ano → Motor** é a mais sólida. |
| **O que precisa ser feito agora?** | Aplicar a migration `V2`, instruir o Worker a extrair a coluna `engine` e calcular variantes no `GiroEngineJob`, e expor a expansão no frontend. |
