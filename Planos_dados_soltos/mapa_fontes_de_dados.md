# Mapa de Fontes de Dados - GiroRápido

> [!NOTE]
> **Objetivo:** Registrar o ecossistema completo de fontes de dados públicas, gratuitas e comerciais no Brasil que alimentam o motor de inteligência do **GiroRápido**. Quanto mais fontes forem cruzadas, maior é a precisão do **Score de Giro** e da **Buy List** recomendada ao lojista.

---

## 1. Dados Oficiais de Frota, Emplacamentos e Documentação (Demanda Real)

Essas fontes informam **o que existe circulando e o que está sendo registrado/transferido nas cidades e estados**.

| Fonte | Tipo de Acesso | O que entrega | Para que serve no GiroRápido | Links / Referência |
| :--- | :--- | :--- | :--- | :--- |
| **SENATRAN / RENAVAM** | CSV / ZIP Mensal | Frota completa por município, marca, modelo, ano e combustível. | Base primária da frota existente em cada cidade. | [dados.gov.br - RENAVAM](https://dados.gov.br/dados/conjuntos-dados/registro-nacional-de-veiculos-automotores-renavam) |
| **FENABRAVE** | Relatórios Mensais (PDF/HTML) | Transações de usados e emplacamentos de novos (Top 50 / Categorias). | Medir o volume de vendas real do mercado mês a mês por categoria. | [Fenabrave Emplacamentos](https://www.fenabrave.org.br/portalv2/Conteudo/emplacamentos) |
| **IBGE Cidades** | **API REST Gratuita** | Contagem total anual de veículos por município e dados demográficos. | Normalização de dados e métricas demográficas regionais. | [IBGE Cidades API](https://cidades.ibge.gov.br/) |
| **ANFAVEA** | Relatórios Mensais / Tabelas | Produção, exportação e vendas diretas da indústria automotiva. | Prever a entrada de modelos novos que virarão seminovos em breve. | [ANFAVEA Estatísticas](https://anfavea.com.br/) |
| **Base dos Dados** | **SQL / Python Lib** | Tabela tratada da SENATRAN/DENATRAN pronta para consulta em nuvem. | Consulta direta via BigQuery/SQL sem precisar baixar CSVs manuais. | [Base dos Dados SENATRAN](https://basedosdados.org/) |

---

## 2. Dados de Mercado, Preço e Desvalorização (Precificação)

Essas fontes informam **quanto o carro vale e a sua tendência histórica de preço/margem**.

| Fonte | Tipo de Acesso | O que entrega | Para que serve no GiroRápido |
| :--- | :--- | :--- | :--- |
| **Tabela FIPE** *(Parallelum / API FIPE)* | **API REST Gratuita** | Histórico de preço mensal por marca, modelo, versão e ano-modelo. | Base oficial de preço de referência e cálculo de desvalorização mensal. |
| **Tabela KBB (Kelley Blue Book Brasil)** | Web Scraping / Consulta | Preço de compra entre particulares, preço de lojista e preço de venda. | Medir o **spread / margem bruta estimada** que o lojista consegue no modelo. |
| **Mobiauto / OLX Index** | Relatórios Públicos | Índices de depreciação, busca e demanda regional por modelo. | Validar variações e comportamento atípico de preço regional. |

---

## 3. Dados de Anúncios e Concorrência (Oferta Local)

Essas fontes informam **quantos carros similares estão anunciados e competindo na mesma região**.

| Fonte | Tipo de Acesso | O que entrega | Para que serve no GiroRápido |
| :--- | :--- | :--- | :--- |
| **OLX (Seção Autos)** | Scraping (Apify / Puppeteer / n8n) | Anúncios ativos filtrados por cidade/raio, preço, ano e tipo (Loja/PF). | Medir a **densidade de concorrência direta** no varejo local e Time-to-Sell. |
| **Webmotors / iCarros / Autoline** | Scraping / APIs de Integradores | Estoque detalhado de concessionárias e revendas independentes. | Mapear o estoque "parado" em lojas concorrentes na microrregião. |

---

## 4. Dados Individuais do Veículo (Busca por Placa)

Fontes para quando o lojista realiza a consulta individual de um veículo na avaliação:

| Fonte | Tipo de Acesso | O que entrega | Para que serve no GiroRápido |
| :--- | :--- | :--- | :--- |
| **API Brasil / InfoPlaca** | API REST Paga (por chamada) | Marca, modelo, cor, município de licenciamento, restrições e ano. | Autopreenchimento instantâneo ao digitar a placa no sistema. |
| **SERPRO / Carteira Digital (SNE)** | API Corporativa Oficial | Histórico de sinistro, roubo/furto, gravame e leilão. | Alertas de risco e segurança na compra para o lojista. |

---

## 5. Como as Fontes se Conectam no Algoritmo de Giro

O diferencial estratégico do **GiroRápido** consiste no **cruzamento das 4 pontas** de dados no banco relacional/NoSQL:

$$\text{Score de Giro} = f(\text{Frota Local [SENATRAN]}, \text{Vendas Mensais [FENABRAVE]}, \text{Oferta Ativa [OLX/Webmotors]}, \text{Margem [FIPE/KBB]})$$

> [!TIP]
> **Cenário Prático de Aplicação:**
> 1. A **SENATRAN** indica a existência de **1.500 unidades** do *VW Polo 2022* licenciadas no município foco.
> 2. A **FENABRAVE** confirma que o modelo é o **2º mais transferido** no estado no mês vigente.
> 3. O **Web Scraping (OLX/Webmotors)** detecta que existem apenas **5 unidades** ativas anunciadas por lojas na cidade.
> 4. **Diagnóstico do GiroRápido:** *"Oportunidade Alta de Compra: Altíssima demanda com escassez de oferta local."*
