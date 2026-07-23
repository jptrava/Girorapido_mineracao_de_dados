# Tecnologias e Requisitos do Sistema - GiroRápido

> [!NOTE]
> **Visão de Engenharia & Negócio:** Este documento especifica o stack de desenvolvimento, as justificativas técnicas para a escolha de cada ferramenta e a matriz de requisitos funcionais e não-funcionais do sistema **GiroRápido**.

---

## 1. Stack Tecnológico & Justificativa de Escolha

| Tecnologia | Componente | Justificativa Técnica / ROI |
| :--- | :--- | :--- |
| **.NET 8 (C#)** | Backend & APIs | Alta performance, compilado, forte suporte para multithreading/WorkerServices e facilidade para hospedar em containers Docker baratos. |
| **n8n (Self-Hosted)** | Orquestração & Ingestão | Ferramenta visual low-code para automação de cron jobs, tratamento inicial de JSONs e facilidade para ajustar seletores de scraping sem recompilar o backend. |
| **Proxies Residênciais** | Burlar Anti-Bot | Garante o bypass de Cloudflare e bloqueios geográficos nos portais OLX e Webmotors simulando conexões domésticas reais. |
| **Redis** | Fila & Cache | Processamento de mensagens em memória de altíssima velocidade (< 2ms) para buffering da ingestão e cache de métricas de giro. |
| **PostgreSQL 16** | Banco de Dados Relacional | Banco ACID robusto para regras de negócio, tabelas indexadas de anúncios e métricas consolidadas por município/DDD. |
| **JSONB / MongoDB** | Armazenamento de Staging | Guardar o payload bruto extraído dos portais para auditoria, debug de scrapers e re-processamento em caso de mudança de regra. |
| **React / Modern Web UI** | Frontend Dashboard | Interface reativa, rápida e adaptada a componentes visuais (gráficos Chart.js e métricas KPI de alta legibilidade). |

---

## 2. Requisitos Funcionais (RF)

| ID | Requisito Funcional | Descrição |
| :--- | :--- | :--- |
| **RF-01** | **Geração de Buy List Pró-Ativa** | O sistema deve exibir um ranking diário dos 20 modelos de veículos com maior liquidez e menor tempo de pátio na microrregião do lojista. |
| **RF-02** | **Cálculo de Time-to-Sell (Tempo de Pátio B2C)** | O sistema deve monitorar a data de primeira publicação e a data de remoção de anúncios de lojas concorrentes para calcular a mediana de dias até a venda. |
| **RF-03** | **Densidade de Concorrência Local** | O sistema deve contabilizar quantos veículos ativos do mesmo ano/modelo/versão existem atualmente em estoque nas lojas concorrentes do mesmo DDD/raio. |
| **RF-04** | **Cruzamento com Dados Oficiais (SENATRAN/FENABRAVE)** | O sistema deve correlacionar a oferta ativa capturada no scraping com a frota licenciada e o volume mensal de transferências da região. |
| **RF-05** | **Filtro de Anúncios Profissionais (B2C)** | O sistema deve isolar e processar apenas anúncios classificados como "Loja/Revenda", descartando ruídos de particulares no cálculo de densidade de concorrência comercial. |
| **RF-06** | **Tratamento de Anúncios Fantasmas** | Anúncios inativos ou sem modificação há mais de 60 dias devem ser sinalizados como "Anúncio Fantasma" e desconsiderados do cálculo de Time-to-Sell. |
| **RF-07** | **Busca e Avaliação Reativa por Modelo** | Permite ao lojista digitar um modelo específico (ex: *Ford Ka 2018*) e ver instantaneamente a liquidez local e a recomendação de compra/avaliação. |

---

## 3. Requisitos Não-Funcionais (RNF)

| ID | Requisito Não-Funcional | Meta Técnica |
| :--- | :--- | :--- |
| **RNF-01** | **Desempenho da API REST** | Endpoints de consulta do Dashboard devem responder em menos de **200ms** (utilizando cache Redis). |
| **RNF-02** | **Capacidade de Ingestão** | A arquitetura de fila (Redis + Worker) deve suportar a ingestão de pelo menos **50.000 anúncios por hora** sem perda de dados. |
| **RNF-03** | **Resiliência de Scraping** | Falhas de scraping em um portal individual não devem interromper o pipeline dos demais portais nem corromper dados históricos. |
| **RNF-04** | **Isolamento Geográfico** | O sistema deve segmentar rigorosamente os dados por DDD / Região Metropolitana para não misturar estatísticas de mercados distantes. |
| **RNF-05** | **Disponibilidade (SLA)** | A API e o Dashboard do sistema devem manter disponibilidade de **99,5%** durante o horário comercial. |
