# GiroRápido - Funcionalidades Futuras e Backlog

> [!NOTE]
> **Escopo: Funcionalidades Futuras e Backlog Pós-MVP**
> Este documento registra as ideias, módulos experimentais e funcionalidades planejadas para fases futuras do GiroRápido. Estes itens estão fora do escopo do MVP inicial (que é estritamente focado em indicar os veículos de maior giro e menor tempo de pátio na região, utilizando dados B2C profissionais).

---

## 1. Módulo Garimpo de Oportunidades & Filtro Geográfico Expandido (Sourcing C2C)
Este módulo é voltado para lojistas que desejam buscar ativamente oportunidades de compra direto de particulares (C2C):
*   **Buscador Ativo:** Scanner que monitora anúncios de particulares na OLX e filtra carros publicados com deságio real em relação à FIPE.
*   **Acesso Direto:** Links originais mapeados pelo robô (OLX/Webmotors) para contato imediato com o vendedor particular.
*   **Expansão de Raio:** Um seletor de distância (ex: *Minha região, 50 km, 100 km, 200 km*) que permite ao lojista buscar garimpos fora do seu município de atuação imediata caso a margem do veículo compense os custos logísticos de transporte.
*   **Pipeline de Limpeza de Dados:** Regras rígidas de processamento de texto para descartar anúncios isca, veículos sinistrados/leilão e anúncios que informem valores de entrada de financiamento (ex: "R$ 10.000 + parcelas").

### Cenário de Uso Relacionado: O Caçador de Oportunidades (Sourcing Proativo)
*   **Problema:** O lojista perde horas navegando manualmente no feed da OLX tentando garimpar carros de particulares com margem.
*   **Como o GiroRápido resolve:** O lojista entra no sistema de manhã e vê a *Buy List* C2C filtrada para sua região. O sistema destaca: *"HB20 2019 anunciado por particular há 1 hora com 12% abaixo da FIPE. O giro deste modelo na região é de 16 dias e a concorrência está baixa"*. O lojista clica no link original e liga imediatamente para fechar a compra.

---

## 2. Módulo "Smart Feirão" (Otimizador de Carteira)
O lojista pode simular e gerar uma carteira de estoque sugerida para feirões de venda de forma proativa:
*   **Inputs do Usuário:** Orçamento total disponível (Budget) e Perfil de Risco/Retorno (ex: *Giro Rápido*, *Margem Máxima* ou *Misto*).
*   **Lógica do Algoritmo:** Resolve o problema de otimização combinatória (Knapsack) filtrando anúncios de particulares (C2C) com maior deságio e aplicando regras de diversificação de estoque (evitar super-representação do mesmo modelo).
*   **Feedback Histórico:** O algoritmo recalcula o peso de atratividade de modelos baseado no histórico de feirões anteriores do próprio lojista.

---

## 3. Painel de Elasticidade de Preço Avançado
*   Gráfico interativo e preditivo detalhando o tempo médio de pátio estimado conforme a faixa de desconto praticada sobre a FIPE (curva de preço de -3%, -6%, -9%, -12% FIPE).
