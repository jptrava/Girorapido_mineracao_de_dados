# Especificação Técnica: Ingestão de Dados e Scraping (n8n & Proxies)

Esta especificação define o fluxo de captura de anúncios de portais públicos (OLX e Webmotors) utilizando o **n8n** como orquestrador de raspagem e serviços de **Proxy Rotativo** para evitar bloqueios.

---

## 1. Escopo de Captura do MVP (Região e Filtros)
Para otimizar o consumo de proxies e a capacidade de processamento, o scraper focará em parâmetros rígidos:
*   **Regiões Geográficas (DDD 11 e 12):**
    *   *Alto Tietê (SP):* Mogi das Cruzes, Suzano, Itaquaquecetuba, Poá, Ferraz de Vasconcelos.
    *   *Vale do Paraíba (SP):* São José dos Campos, Taubaté, Jacareí.
*   **Filtros de Veículos:**
    *   Faixa de preço: Até R$ 60.000.
    *   Tipos de carroceria: Hatch, Sedan Compacto, Minivan/Familiar.
    *   Anunciantes: Foco em **Particular** (C2C) para a Buy List, mas capturando **Lojas** (B2C) para cálculo de densidade e concorrência.

---

## 2. A Estratégia de Scraping no n8n

O n8n fará a raspagem através de requisições HTTP direcionadas para as APIs internas ou páginas dos portais.

### A. OLX (Estratégia de Captura)
*   **Método:** A OLX carrega os anúncios em suas páginas HTML, mas possui os dados limpos estruturados dentro de uma tag `<script id="__NEXT_DATA__" type="application/json">` ou via API GraphQL interna.
*   **Fluxo do n8n:**
    1.  Fazer requisição GET na URL de pesquisa do filtro (ex: `https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-sp/vale-do-paraiba-e-litoral-norte?pe=60000`).
    2.  Extrair a tag JSON `__NEXT_DATA__` usando um nó de código Javascript (Regex ou Cheerio).
    3.  Mapear os dados do anúncio: `id`, `title`, `price`, `mileage` (KM), `year` (ano), `location` (cidade/bairro), `pubDate` (data de publicação) e `url`.

### B. Webmotors (Estratégia de Captura)
*   **Método:** A Webmotors utiliza uma API REST JSON pública para carregar suas buscas. As requisições são feitas para endpoints de busca (ex: `https://www.webmotors.com.br/api/search/car...`).
*   **Fluxo do n8n:**
    1.  Fazer requisição POST/GET na API de busca com os parâmetros geográficos (latitude/longitude ou cidades) e preço de até R$ 60.000.
    2.  Receber o JSON limpo contendo a lista de anúncios.
    3.  Aproveitar o JSON bruto com todas as especificações do carro.

---

## 3. O Gargalo Anti-Bot e a Solução de Proxy Rotativo

Tanto a OLX quanto a Webmotors utilizam **Cloudflare** para barrar scrapers. Se rodarmos o n8n no nosso servidor local ou VPS comum, receberemos erro `403 Forbidden` ou desafio de Captcha no primeiro minuto.

### Como funcionam os Proxies no n8n:
1.  **Proxies Residenciais Rotativos (Recomendado):**
    *   Em vez de usarmos proxies de Data Center (IPs de servidores), contratamos serviços de proxies residenciais (IPs de conexões domésticas como Claro, Vivo, etc.). O Cloudflare raramente bloqueia IPs residenciais porque são de usuários reais.
    *   **Rotação por Requisição:** Cada requisição HTTP disparada pelo n8n passa pelo servidor de proxy, que encaminha para o portal usando um IP diferente a cada chamada.
2.  **Configuração no n8n:**
    *   No nó **HTTP Request** do n8n, ativamos a opção de Proxy nas configurações avançadas e inserimos as credenciais fornecidas pelo serviço de proxy:
        *   `Proxy Server`: `http://pr.oxylabs.io:7777` (Exemplo)
        *   `Username/Password`: Credenciais da conta de proxy.

---

## 4. O Fluxo de Trabalho (Workflow) do n8n

O workflow do n8n será dividido em 3 fases:

```mermaid
graph TD
    A[Cron: Executa Diariamente] --> B[Loop de Paginação por Portal]
    B --> C[HTTP Request via Proxy Rotativo]
    C --> D[Extrair JSON do Anúncio]
    D --> E[Enviar Webhook para Web API .NET]
    E --> F[API .NET enfileira no Redis]
```

1.  **Trigger (Cron):** Dispara o fluxo diariamente às 01:00 AM (horário de baixo tráfego).
2.  **Pagination Loop:** O n8n faz a paginação (Página 1, Página 2, Página 3...) até encontrar anúncios com data anterior a 3 dias atrás (indicando que já processou anúncios mais antigos).
3.  **HTTP Request Node:** Configurado com atraso de **1.5 a 3 segundos** entre chamadas para não sobrecarregar as sessões de proxy e evitar padrões robóticos.
4.  **Webhook Node (Saída):** Envia os dados limpos estruturados para o backend em .NET através de uma chamada `POST /api/v1/ingest`.

---

## 5. Serviços de Proxy Sugeridos para o MVP
1.  **Webshare (Custo-Benefício):** Excelente para o início. Oferece planos baratos de proxies residenciais rotativos cobrando por GB de tráfego consumido.
2.  **Smartproxy / Oxylabs (Alta Performance):** Maior pool de IPs do Brasil, ideais para escala, embora com custo mensal mais elevado.
