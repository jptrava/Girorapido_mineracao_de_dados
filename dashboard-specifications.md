# Tela Principal — Ranking de Giro por Modelo

## Objetivo da tela
Mostrar ao lojista, ordenado do **menor pro maior tempo de giro**, quais modelos de carro vendem mais rápido na região — pra ele decidir o que comprar pro estoque.

## Fonte dos dados (MVP)
Só os anúncios monitorados (sem API externa). O job diário compara os anúncios do dia com o dia anterior, detecta quando um anúncio sai do ar, e calcula o tempo que ficou no ar (`daysOnMarket`). Isso alimenta uma tabela agregada por modelo/região/período, que é o que a tela consome.

---

## 1. Filtros (topo da tela)

| Filtro | Opções | Observação |
|---|---|---|
| Região | lista de regiões monitoradas | obrigatório, define o escopo dos dados |
| Período | Atual (últimos 30 dias) / Esta semana / Este mês / Mês passado | "Atual" é o default ao abrir a tela |
| Categoria (opcional no MVP) | Hatch, Sedan, SUV, etc. | pode entrar em fase 2 se não tiver essa info no anúncio |

## 2. Lista/ranking principal

Cada linha representa **um modelo** (agregado, não um anúncio individual). Ordenado por menor tempo de giro primeiro.

| Campo | Descrição | Origem |
|---|---|---|
| Marca + Modelo | ex: "Chevrolet Onix" | `brand` + `model` do anúncio |
| Tempo médio de giro | em dias, é o dado principal/destaque da linha | calculado: média de `daysOnMarket` dos anúncios finalizados no período |
| Quantidade de anúncios na amostra | quantos anúncios entraram nessa média | contagem de anúncios finalizados no período |
| Preço médio | média de preço dos anúncios daquele modelo | média de `price` |
| Variação vs. período anterior (opcional no MVP) | seta ↑/↓ comparando com o período anterior | diferença entre o `avgDaysOnMarket` do período atual e do anterior |

## 3. Comportamento ao trocar o filtro de período
Trocar o período **não recalcula nada em tempo real** — só busca a linha correspondente na tabela agregada (que já é recalculada todo dia pelo job). O ranking reordena de acordo com os dados daquele período.

## 4. Estado vazio / poucos dados
Se um modelo tiver amostra muito pequena (ex: menos de 3 anúncios finalizados no período), sinalizar isso na tela (ex: "amostra pequena") pra não passar falsa confiança no número.

---

## 5. Ação da linha
Clicar em um modelo abre o **modal de detalhe** (especificação separada) com a lista de anúncios que compõem aquela média, preço médio, mínimo/máximo etc.

---

## Resumo pro dev — o que precisa existir no backend pra essa tela funcionar
1. Job diário de scraping salvando os anúncios brutos (já existe, é o JSON compartilhado).
2. Processo diário que compara anúncios de hoje vs. ontem, marca `removedAt` e calcula `daysOnMarket` de quem saiu do ar.
3. Tabela agregada `model_period_stats` (brand, model, region, periodType, periodStart, periodEnd, avgDaysOnMarket, sampleSize, avgPrice), recalculada todo dia.
4. Endpoint que recebe `region` + `period` e devolve a lista ordenada por `avgDaysOnMarket` — é isso que a tela principal consome.
