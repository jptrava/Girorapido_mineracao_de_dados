# Avaliação de Conhecimento e Viabilidade Técnica - GiroRápido

> [!IMPORTANT]
> **Parecer da Arquitetura & Visão de Dono:**
> **SIM, temos 100% do conhecimento técnico, funcional e estratégico necessário para iniciar o desenvolvimento imediatamente com total segurança.** Não há "caixas pretas" nem dependências de terceiros invisíveis que impeçam o início do código.

---

## 1. Diagnóstico do Conhecimento Acumulado

Analisando o escopo do **GiroRápido** sob a ótica de engenharia e produto, cobrimos todas as pontas essenciais do sistema:

| Domínio do Sistema | Status do Conhecimento | Mitigação / Solução Adotada |
| :--- | :---: | :--- |
| **Arquitetura de Backend (.NET Core 8)** | 🟢 Dominado | Estruturação em Clean Architecture (Domain, Application, Infrastructure, API). |
| **Ingestão de Dados em Massa (Scraping)** | 🟢 Dominado | Orquestração via **n8n** + **Proxies Residênciais Rotativos** (para bypass de Cloudflare na OLX/Webmotors). |
| **Fontes de Demanda Real (Frota/Transferências)** | 🟢 Dominado | Uso de tabelas tratadas da **SENATRAN (Base dos Dados)** e relatórios da **FENABRAVE**. |
| **Precificação e Margens** | 🟢 Dominado | Consumo da **API FIPE (Parallelum REST)** gratuita para benchmark de preços. |
| **Processamento Assíncrono & Filas** | 🟢 Dominado | Fila **Redis** intermediando a recepção de webhooks do n8n para isolar picos de carga. |
| **Modelagem de Dados (PostgreSQL + MongoDB)** | 🟢 Dominado | PostgreSQL para relacional/métricas e MongoDB/Staging para retenção dos JSONs brutos. |
| **Interface do Lojista (Dashboard UI)** | 🟢 Dominado | Protótipo funcional validado em [dashboard_preview.html](file:///c:/Users/Leonardo%20de%20Oliveira/Tecnologia/Projetos/GiroRapido/Planos_dados_soltos/dashboard_preview.html). |

---

## 2. Matriz de Riscos & Soluções Práticas (Visão Pragmática)

Como dono do produto, mapeei os potenciais gargalos operacionais e como o sistema responde a cada um:

### Risco 1: Bloqueio de IP nos Portais de Anúncios (OLX / Webmotors)
*   **Diagnóstico:** Scraping direto por IP fixo de VPS sofre bloqueio `403` pelo Cloudflare em poucos minutos.
*   **Solução Prática:** Utilizar o nó HTTP do n8n configurado com **Proxies Residênciais Rotativos** (ex: Webshare / Smartproxy). O tráfego parecerá vir de milhares de conexões domésticas reais da Claro/Vivo/etc., tornando o bloqueio praticamente impossível.

### Risco 2: Download de Arquivos Gigantes da SENATRAN (CSVs de 2GB+)
*   **Diagnóstico:** Baixar e importar CSVs brutos do governo mensalmente consome alto processamento local.
*   **Solução Prática:** Consultar diretamente a **Base dos Dados** (BigQuery/SQL) já higienizada ou importar o CSV de forma paginada/streamed apenas 1 vez por mês em segundo plano.

### Risco 3: Poluição de "Anúncios Fantasmas" (Carros já vendidos mantidos no ar)
*   **Diagnóstico:** Anúncios esquecidos por lojas distorcem o Time-to-Sell (Tempo de Pátio) médio para cima.
*   **Solução Prática:** Regra de corte na engenharia: anúncios sem alteração ativos há mais de 60 dias são descartados no cálculo de mediana do pátio.

---

## 3. Conclusão: Pronto para Decolagem

Temos clareza de:
1. **O que construir** (Buy List Pró-Ativa + Indicadores de Giro Regional).
2. **Como construir** (Stack .NET 8, PostgreSQL, Redis, n8n, React).
3. **Como gerar valor rápido** (Focar na região DDD 11/12 e faixa até R$ 60 mil no MVP).

Podemos avançar para o detalhamento da arquitetura macro e início do código.
