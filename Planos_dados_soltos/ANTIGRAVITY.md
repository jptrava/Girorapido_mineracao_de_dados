# GiroRápido - SaaS de Inteligência de Giro Automotivo

> [!NOTE]
> **Escopo: MVP (Mínimo Produto Viável)**
> Este documento registra o escopo oficial do MVP do GiroRápido. O sistema é projetado exclusivamente para indicar quais modelos de veículos possuem a maior liquidez e saída regional, analisando o mercado profissional de lojistas (B2C) concorrentes. Toda parte de sourcing direto (garimpo C2C) e otimização de capital avançada está no backlog futuro em `FUTURE_FEATURES.md`.

Este documento registra o contexto de negócio, arquitetura e estratégia de desenvolvimento para o projeto **GiroRápido**.

---

## 1. Objetivo do Sistema
Construir um software B2B (SaaS) voltado para donos de lojas de veículos seminovos e concessionárias. O principal módulo do sistema é uma **Buy List Inteligente** (Lista de Compras Pró-Ativa), que indica ao lojista exatamente quais modelos de carros têm a maior liquidez (volume de saídas) e o menor tempo de pátio na região dele, otimizando o giro de capital e evitando estoque encalhado. O lojista utiliza seus próprios canais de compra (rede de repasses, leilões, parcerias) para adquirir os veículos listados.

---

## 2. Estratégia de Captura de Dados (Scoping)
Como não possuímos uma base inicial de milhares de lojas integradas, a inteligência de giro será gerada via **Web Scraping** de dados públicos de anúncios de lojistas/revendas (B2C) nos grandes portais (OLX e Webmotors).

Para viabilizar o MVP com baixo custo e precisão estatística imediata, adotaremos uma estratégia **Hiperlocal**:
*   **Escopo Geográfico Reduzido:** Limitar a raspagem inicial a uma região específica (ex: Alto Tietê e Vale do Paraíba - DDD 11 e 12).
*   **Foco em Nicho de Alto Giro:** Focar os scrapers na faixa de preço de maior volume no mercado nacional (carros populares, hatches e sedans compactos até R$ 60 mil).

---

## 3. Métricas Core a Serem Calculadas
O sistema rastreará os anúncios diariamente e processará as seguintes informações:
1.  **Time-to-Sell (Tempo de Pátio B2C):** Diferença de dias entre a primeira aparição do anúncio de uma loja e o momento em que ele sai do ar em definitivo (assumindo a venda do veículo).
2.  **Volume de Saída (Giro):** Contagem de anúncios de lojas removidos (vendidos) no período dos últimos 30 dias na microrregião.
3.  **Densidade de Concorrência Local:** Volume de anúncios ativos do mesmo modelo em lojas concorrentes da região para evitar saturação de estoque.

---

## 4. Stack Tecnológica Proposta
*   **Orquestração e Ingestão (n8n):** Gerenciamento dos agendamentos de CRONs, requisições HTTP utilizando serviços de Proxy Rotativo (para burlar bloqueios anti-bot como Cloudflare) e o fluxo inicial de webhooks.
*   **Backend e Processamento (.NET / C#):** Web API em .NET que recebe os payloads brutos do n8n. Um `BackgroundService` (Worker) assíncrono processará filas no Redis, realizando a higienização de strings (normalização de marcas/modelos) e os cálculos estatísticos de giro.
*   **Banco de Dados (PostgreSQL / MongoDB):** Banco relacional (PostgreSQL) para regras de negócio e dados consolidados, combinado com uma estrutura NoSQL (MongoDB) ou tabelas de staging para armazenar os JSONs brutos extraídos dos portais.
*   **Frontend (React):** Dashboard limpo focado em gráficos de tendências, Time-to-Sell regional e ranking de modelos mais quentes para compra.

---

## 5. Metodologia: Spec-Driven Development (Desenvolvimento Guiado por Especificações)
O desenvolvimento será guiado por especificações técnicas detalhadas antes de qualquer implementação de código. Para cada módulo:
1.  Escreveremos as especificações de requisitos, contratos de API e schemas de banco.
2.  Alinharemos o design técnico e cenários de erro antes da codificação.
3.  Implementaremos e testaremos contra a especificação definida.

---

## 6. Referência de Mercado: AutoCerto vs. GiroRápido
O **AutoCerto** é uma ferramenta de referência onde o lojista pesquisa um carro específico reativamente para ver estatísticas de "saída" (volume de vendas), estoque e precificação na avaliação.
*   **Diferencial do GiroRápido (Proativo):** Em vez de apenas esperar a pesquisa reativa do lojista, o GiroRápido gera uma **Buy List Pró-Ativa** mapeando quais carros têm maior saída regional e menor tempo de pátio em lojas concorrentes, sugerindo ativamente ao lojista o perfil de veículo que ele deve comprar agora de sua rede de parceiros/leilões para garantir giro rápido.

---

## 7. Cenários de Uso (A Visão do Lojista)

### Cenário 1: Decisão de Compra/Troca na Avaliação
*   **Problema:** Um cliente quer entregar um Ford Ka 2018 como entrada. O lojista precisa decidir se aceita e por quanto avaliar o veículo, mas não sabe se o pátio local está saturado daquele modelo.
*   **Como o GiroRápido resolve:** Ele digita o modelo no dashboard e vê que a densidade do Ford Ka 2018 subiu 30% na última semana na região, aumentando o tempo de pátio para 32 dias em média nas outras lojas. Para mitigar o risco de estoque parado, o lojista faz uma proposta de avaliação mais conservadora, ou decide recusar o carro.

### Cenário 2: Liberação de Capital de Giro (Desencalhe de Pátio)
*   **Problema:** Um carro está parado no pátio do lojista há 45 dias gerando custo de oportunidade. Ele precisa entender a velocidade média de rotação da concorrência para calibrar seu estoque.
*   **Como o GiroRápido resolve:** Ele consulta o painel de giro e vê que a média local de venda daquele modelo pelas lojas concorrentes é de 15 dias. Sabendo que seu carro está acima da média, o lojista consegue tomar decisões de repasse rápido ou campanhas locais focadas para desencalhar o veículo e liberar o capital de giro.

---

## 8. Processamento e Higienização de Dados B2C
Para garantir a integridade dos dados e evitar distorções estatísticas decorrentes de "anúncios fantasmas" ou erros das plataformas, o sistema aplica regras rígidas de processamento:
*   **Filtro Profissional:** Captura exclusiva de anúncios marcados como "Loja", "Revenda" ou "Profissional" nos portais OLX e Webmotors, isolando e descartando o ruído de anúncios C2C informais.
*   **Detecção de Anúncios Fantasmas:** Anúncios que permanecem ativos sem nenhuma alteração por mais de 60-90 dias são isolados para não inflar artificialmente o cálculo do Time-to-Sell médio regional.
*   **Mapeamento de Re-publicação:** Algoritmo de identificação que reconhece se um veículo com as mesmas características de quilometragem, ano, versão e localidade foi deletado e recriado em menos de 7 dias, tratando como continuação do mesmo período de pátio em vez de uma nova venda.
