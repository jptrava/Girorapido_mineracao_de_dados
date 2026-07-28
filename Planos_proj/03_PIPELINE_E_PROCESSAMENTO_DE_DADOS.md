# Pipeline e Processamento de Dados - GiroRápido

> [!NOTE]
> **Visão de Engenharia de Dados:** Este documento detalha como os dados brutos capturados de múltiplas fontes são transformados em **Inteligência de Liquidez Automotiva** limpa, confiável e estatisticamente precisa.

---

## 1. Fluxo Integrado das 4 Pontas de Dados

```mermaid
sequenceDiagram
    autonumber
    participant SENATRAN as SENATRAN / FENABRAVE
    participant FIPE as API FIPE
    participant SCRAPER as n8n + Proxy Rotativo
    participant API as Web API / Redis
    participant WORKER as .NET Worker Service
    participant DB as PostgreSQL

    rect rgb(240, 248, 255)
        note right of SENATRAN: Ingestão Mensal de Frota e Demanda Real
        SENATRAN->>DB: Carga da Frota por Município & Emplacamentos
    end

    rect rgb(255, 245, 238)
        note right of FIPE: Atualização Mensal de Precificação
        FIPE->>DB: Atualização da Tabela de Referência FIPE
    end

    rect rgb(240, 255, 240)
        note right of SCRAPER: Captura Diária de Oferta Ativa (01:00 AM)
        SCRAPER->>SCRAPER: Raspagem OLX & Webmotors via Proxy Residencial
        SCRAPER->>API: POST /api/v1/ingest (Payload Bruto JSON)
        API->>API: Valida Token & Enfileira no Redis
        API-->>SCRAPER: 202 Accepted
    end

    rect rgb(255, 250, 205)
        note right of WORKER: Processamento & Regras de Negócio em 2º Plano
        WORKER->>API: Consome Fila Redis (Pop JSON)
        WORKER->>WORKER: Normaliza String de Marca/Modelo (Fuzzy Match)
        WORKER->>WORKER: Identifica Anúncios Removidos (Time-to-Sell)
        WORKER->>WORKER: Trata Anúncios Fantasmas (> 60 dias)
        WORKER->>DB: Salva Métricas Consolidadas & Atualiza Buy List
    end
```

---

## 2. Regras de Limpeza & Higienização de Dados

Para evitar distorções estatísticas decorrentes de textos mal formatados nos portais, o sistema aplica um pipeline estrito de higienização:

### A. Normalizador de Marca, Modelo e Versão (Dicionário + Fuzzy Matching)
*   **Problema:** O mesmo veículo é cadastrado de formas diferentes:
    *   *OLX:* `"VW - VOLKSWAGEN POLO 1.0 MPI"`
    *   *Webmotors:* `"VOLKSWAGEN POLO 1.0 MPI 12V FLEX 4P MANUAL"`
    *   *SENATRAN:* `"VW/POLO 1.0 MPI"`
*   **Solução (.NET Service):** Algoritmo de higienização que extrai a chave primária padronizada:
    *   `Make`: `VOLKSWAGEN`
    *   `Model`: `POLO`
    *   `Version`: `1.0 MPI`
    *   `UnifiedKey`: `VW_POLO_1.0_MPI`

### B. Cálculo de Time-to-Sell (Tempo de Pátio B2C)
> *Para o detalhamento completo dos algoritmos, consulte [06_INSIGHTS_E_REGRAS_MONITORAMENTO_TIME_TO_SELL.md](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/Planos_proj/06_INSIGHTS_E_REGRAS_MONITORAMENTO_TIME_TO_SELL.md)*

1.  **Primeira Aparição ($T_{start}$):** O sistema prioriza a data de criação nativa `create_date` / `publish_date` do payload JSON retornado pelo portal.
2.  **Monitoramento Leve (HTTP HEAD):** Em vez de raspagem completa diária, o sistema efetua chamadas de cabeçalho `HEAD` para validar a URL do anúncio com consumo mínimo de dados.
3.  **Remoção / Venda ($T_{end}$):** Se o anúncio retornar `404 / 302 Redirect` por 3 checagens consecutivas, é marcado como `STATUS = SOLD` com $T_{end}$ retroativo à primeira falha.
4.  **Corte Estatístico:** Anúncios vendidos com menos de 24 horas são isolados (possível erro de postagem do anunciante).

### C. Mapeamento de Re-Publicação (Anúncio Recriado / Dealer Bumping)
*   **Regra:** Se uma loja deleta um anúncio (ex: *Onix 2021*) e cria outro anúncio idêntico (mesmo Seller, Marca, Modelo, Placa e KM similar) dentro de 5 a 7 dias, o algoritmo unifica os registros, mantendo o $T_{start}$ original para não zerar erroneamente o tempo de pátio acumulado.

### D. Filtro de Anúncios Fantasmas
*   **Regra:** Anúncios que permanecem ativos sem nenhuma alteração de preço ou fotos por mais de 60-90 dias são marcados como `IS_GHOST = true` e excluídos do cálculo da mediana de giro da região.

---

## 3. Fontes de Dados e Métodos de Ingestão

| Fonte | Frequência | Método de Ingestão | Chave de Ligação |
| :--- | :--- | :--- | :--- |
| **SENATRAN / Base dos Dados** | Mensal | Importação CSV / Query BigQuery | `Município (IBGE) + Marca + Modelo + Ano` |
| **FENABRAVE** | Mensal | Scraping PDF/HTML | `Categoria + Volume Estadual` |
| **API FIPE** | Mensal | REST API (`parallelum.com.br`) | `Código FIPE + AnoModelo` |
| **OLX (Autos)** | Diária (01:00 AM) | Scraping n8n (`__NEXT_DATA__` JSON) | `URL + Anúncio ID` |
| **Webmotors** | Diária (02:00 AM) | Scraping n8n (API JSON Interna) | `Webmotors ID` |

---

## 4. Por que Cruzar Anúncios (Scraping) + APIs Oficiais (SENATRAN/FENABRAVE/FIPE)?

> [!IMPORTANT]
> **O Segredo Estratégico do GiroRápido:** O cruzamento das duas fontes é o que gera a **precisão imbatível** do sistema. Nem o scraping sozinho nem as APIs sozinhas resolveriam o problema completo do lojista.

### A. O papel do Scraping de Anúncios (OLX / Webmotors)
*   **Entrega:** O **Tempo de Pátio Real (Time-to-Sell)** exato que o usuário mencionou ($T_{start}$ a $T_{end}$ no ar) e a **Densidade de Concorrência Ativa** (quantas lojas estão vendendo aquele modelo hoje no DDD).
*   **Limitação do Scraping isolado:** O anúncio pode sair do ar porque a loja desistiu de vender ou mudou de plataforma. O scraping não sabe o tamanho total da frota da cidade.

### B. O papel das APIs / Dados Oficiais (SENATRAN / FENABRAVE / FIPE)
*   **Entrega:** O **Volume Real de Demanda (Transferências)** e o **Tamanho da Frota Ativa** na cidade.
*   **Validação Cruzada:** Se o scraping mostra que o *Onix 2021* sai do ar em 10 dias **E** os dados da SENATRAN/FENABRAVE confirmam alta taxa de transferências daquele modelo no município, o GiroRápido valida com **100% de confiança** que o carro realmente vende rápido e tem liquidez garantida!

$$\text{Score de Giro} = \underbrace{\text{Tempo de Pátio [Scraping B2C]}}_{\text{Ex: 10 dias no ar}} \times \frac{\text{Demanda Real [SENATRAN / FENABRAVE]}}{\text{Oferta Ativa Concorrente [Scraping B2C]}}$$

