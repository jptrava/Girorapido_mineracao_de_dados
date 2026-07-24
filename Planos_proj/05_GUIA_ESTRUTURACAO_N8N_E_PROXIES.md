# Guia Técnico: Estruturação dos Workflows no n8n, Proxies Residenciais & Expansão de Portais

Este documento orienta a estruturação da **Fase 3 do GiroRápido**, detalhando a engenharia dos workflows no **n8n**, a necessidade e configuração de **Proxies Residenciais Rotativos**, e como estender a captura para novos portais (Mercado Livre, iCarros, Mobiauto, Kavak).

---

## 1. Arquitetura Geral da Ingestão via n8n

O **n8n** atua como a camada de captura assíncrona. Ele faz o trabalho pesado de web scraping/HTTP requests e entrega payloads padronizados em rajadas (batches) para o endpoint seguro da nossa **API .NET 9**.

```mermaid
flowchart TD
    subgraph n8n ["n8n Orchestration Layer"]
        A[Cron Trigger 01:00 AM] --> B[Loop de DDDs & Marcas]
        B --> C{Seletor de Portal}
        
        C -->|OLX| D1[HTTP Request OLX + Proxy Residencial]
        C -->|Webmotors| D2[HTTP Request Webmotors REST API]
        C -->|Mercado Livre| D3[HTTP Request Mercado Livre API]
        C -->|iCarros / Mobiauto| D4[HTTP Request iCarros / Mobiauto]
        
        D1 --> E1[Code Node: Extract __NEXT_DATA__]
        D2 --> E2[Code Node: Parse SearchResults JSON]
        D3 --> E3[Code Node: Parse ML Items JSON]
        D4 --> E4[Code Node: Parse Portal JSON]
        
        E1 --> F[Normalizer Node: Padroniza p/ IngestListingItemDto]
        E2 --> F
        E3 --> F
        E4 --> F
        
        F --> G[HTTP Webhook POST p/ .NET API]
    end

    subgraph API [".NET 9 Web API + Infrastructure"]
        G -->|Header: X-Api-Key| H[IngestionController / ApiKeyAttribute]
        H --> I[Mediator: IngestListingsCommand]
        I --> J[Redis Stream Buffer: giro:listings:stream]
    end
```

---

## 2. Estratégia de Proxies: Vale a pena começar agora?

### ⚠️ A Resposta Curta: **SIM, para OLX e Webmotors é indispensável.**

#### Por que Proxies de Datacenter (AWS, DigitalOcean, VPS) FALHAM em Scraping de Carros?
* Portais de veículos utilizam proteções de ponta como **Cloudflare Bot Management**, **DataDome** e **Imperva Incapsula**.
* IPs de servidores (AWS, Hetzner, etc.) são identificados instantaneamente, resultando em respostas **HTTP 403 Forbidden**, **HTTP 429 Too Many Requests** ou desafios de **CAPTCHA**.

#### O que é um Proxy Residencial Rotativo?
* É um serviço que roteia suas requisições HTTP através de conexões de internet residenciais reais (Vivo, Claro, NET, TIM).
* **Rotativo**: Cada requisição feita pelo n8n ganha um IP diferente de um cidadão brasileiro real, tornando o bloqueio pelos portais virtualmente impossível.

---

### Provedores de Proxy Recomendados

| Provedor | Modelo de Cobrança | Recomendação / Uso no GiroRápido |
| :--- | :--- | :--- |
| **Webshare** | Preço fixo / GB barato | **(Recomendado p/ Início/Dev)** Excelente custo-benefício para prototipagem e testes com pouca banda. |
| **IPRoyal** | Pago por GB sem expiração | Ótimo para scraping sob demanda sem assinatura mensal fixa. |
| **Bright Data / Smartproxy** | Corporativo por GB | Ideal para ambiente de produção enterprise (maior pool de IPs no Brasil). |

---

## 3. Estruturação Detalhada dos Workflows no n8n

### Workflow 1: OLX Scraper (Engenharia de Extração)
A OLX renderiza a listagem usando React / Next.js. Toda a informação completa dos carros (preço, ano, km, modelo, versão, bairro, cidade) vem embutida em uma tag `<script id="__NEXT_DATA__">` no HTML.

* **Nó 1: Schedule Trigger**: Executa diariamente (ex: às 01:00 AM).
* **Nó 2: HTTP Request (Com Proxy)**:
  * URL: `https://sp.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios?o={{$json.page}}`
  * Proxy Settings: Habilitar Proxy HTTP com a URL do provedor (ex: `http://user:pass@proxy.webshare.io:8080`).
  * Header: `User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36...`
* **Nó 3: Code Node (Extração do JSON)**:
  ```javascript
  const html = $input.first().json.data;
  const regex = /<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s;
  const match = html.match(regex);
  if (match) {
    const nextData = JSON.parse(match[1]);
    const ads = nextData.props.pageProps.ads || [];
    return ads.map(ad => ({ json: ad }));
  }
  return [];
  ```
* **Nó 4: Normalizer (Code Node)**: Transforma o formato da OLX no padrão `IngestListingItemDto`.
* **Nó 5: HTTP Request (Webhook .NET)**:
  * Method: `POST`
  * URL: `http://localhost:5000/api/v1/ingest/listings` (ou URL da API na nuvem)
  * Headers: `X-Api-Key: giro_secret_key_n8n_2026`, `Content-Type: application/json`
  * Body: `{ "listings": [ ...itens ] }`

---

### Workflow 2: Webmotors Scraper (Engenharia via REST API)
A Webmotors consome uma API REST pública interna que retorna JSON puro.

* **Nó 1: HTTP Request**:
  * Method: `POST`
  * URL: `https://www.webmotors.com.br/api/search/car`
  * Headers: `User-Agent`, `Referer: https://www.webmotors.com.br/carros/sp`
  * Body JSON:
    ```json
    {
      "Page": 1,
      "RecordsPerPage": 24,
      "FilterResult": {
        "State": "SP"
      }
    }
    ```
* **Nó 2: Code Node**: Mapeia a lista `SearchResults` da Webmotors para o formato do GiroRápido.

---

## 4. Expansão para Novos Portais (Mercado Livre, iCarros, Mobiauto, Kavak)

Expandir a captura para novas plataformas fortalece muito o cálculo da velocidade de giro e densidade da concorrência!

### 📊 Comparativo dos Novos Portais para Integração

```
┌───────────────────┬─────────────────────────────┬───────────────────────────┬──────────────────────────┐
│ Portal            │ Facilidade de Scraping      │ Tipo de Fonte / Formato   │ Necessita Proxy?         │
├───────────────────┼─────────────────────────────┼───────────────────────────┼──────────────────────────┤
│ Mercado Livre     │ 🌟🌟🌟🌟🌟 (Muito Fácil)     │ API REST Oficial Pública  │ Não (Tem API Gratuita)   │
│ iCarros           │ 🌟🌟🌟 (Média)              │ HTML + REST API Interna   │ Sim                      │
│ Mobiauto          │ 🌟🌟🌟🌟 (Fácil)            │ REST API Interna          │ Sim (Leve)               │
│ Kavak             │ 🌟🌟🌟🌟 (Fácil)            │ GraphQL / REST API        │ Não                      │
└───────────────────┴─────────────────────────────┴───────────────────────────┴──────────────────────────┘
```

### 1. Mercado Livre Autos (A Fonte Mais Fácil de Integrar)
O Mercado Livre possui uma **API REST aberta** sem necessidade de scraping complexo!
* **Endpoint da API do ML**:
  `GET https://api.mercadolibre.com/sites/MLB/search?category=MLB1744&state=TUxCUFNQYW8xT2FtbQ` (Filtro por carros em SP).
* **Vantagens**: Retorna preço, localização, título, quilometragem e foto em JSON direto sem precisar de Proxy Residencial.

### 2. iCarros (Itaú)
* Utiliza um mix de páginas HTML e chamadas de busca paginada.
* Exige Proxy Residencial, mas possui excelente volume em concessionárias e lojas multimarcas.

### 3. Mobiauto
* Plataforma focada em lojas físicas multimarcas de repasse e varejo.
* Consome endpoints JSON internos bem leves.

### 4. Kavak
* Estoque próprio padronizado. Excelente indicador de preços de compra/venda de veículos seminovos de alto giro.

---

## 5. Estrutura do Payload Universal Enviado para a .NET API

Não importa se a origem é OLX, Webmotors, Mercado Livre ou iCarros, o nó final do n8n sempre enviará o payload no seguinte padrão para a nossa API:

```json
{
  "listings": [
    {
      "sourcePortal": "OLX",
      "externalId": "1284950392",
      "dealerName": "Auto Shopping Ipiranga",
      "price": 48500.00,
      "mileage": 32000,
      "brand": "Volkswagen",
      "model": "Polo",
      "version": "1.0 MPI 12V FLEX",
      "modelYear": 2021,
      "fipeCode": "005481-0",
      "regionDDD": 11,
      "city": "São Paulo",
      "neighborhood": "Alto do Ipiranga",
      "state": "SP",
      "zipCode": "04200-000",
      "url": "https://sp.olx.com.br/autos-e-pecas/carros/vw-polo-2021-1284950392"
    },
    {
      "sourcePortal": "MercadoLivre",
      "externalId": "MLB984729102",
      "dealerName": "Multimarcas Mogi",
      "price": 47000.00,
      "mileage": 41000,
      "brand": "Fiat",
      "model": "Argo",
      "version": "1.0 DRIVE FLEX",
      "modelYear": 2020,
      "fipeCode": "001452-1",
      "regionDDD": 11,
      "city": "Mogi das Cruzes",
      "neighborhood": "Centro",
      "state": "SP"
    }
  ]
}
```

---

## 6. Recomendação Prática de Execução

1. **Para os testes do protótipo no n8n**:
   * Comece criando o workflow do **Mercado Livre Autos** (pois é via API pública e não precisa de proxy). É perfeito para validar a primeira rajada de dados reais caindo no Redis Stream da nossa API!
   * Em seguida, configure uma conta no **Webshare** (ou IPRoyal) para obter os dados de acesso do Proxy Residencial/HTTP.
   * Crie os workflows da **OLX** e **Webmotors** conectando os nós HTTP ao Proxy.
