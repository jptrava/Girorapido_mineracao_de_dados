# Giro Rápido

SaaS para lojistas de seminovos: mostra quais carros saem mais rápido do pátio e onde comprá-los bem.

## Vendedores

**Loja**:
Anunciante profissional (concessionária ou revenda, PJ). É a única base do cálculo de giro.
_Avoid_: Dealer, concessionária (como termo genérico), PJ (em texto de UI)

**Particular**:
Pessoa física vendendo o próprio carro. Nunca entra no cálculo de giro.
_Avoid_: PF (em texto de UI), pessoa física, vendedor direto

## Giro

**Giro**:
Tempo entre o anúncio de uma loja aparecer e sair do ar por venda, medido por grupo.
_Avoid_: Tempo de pátio (aceito na fala com o lojista), velocidade de venda

**Grupo**:
Conjunto de anúncios com o mesmo modelo, ano e UF (e opcionalmente cidade), sobre o qual as métricas são calculadas.
_Avoid_: Segmento, cluster

**Mediana de saída**:
Preço mediano pelo qual os anúncios de loja de um grupo saíram do ar como vendidos.
_Avoid_: Preço de venda, preço de mercado

## Compra

**Oportunidade**:
Anúncio de particular ativo, de um modelo da lista de alvos, com preço suficientemente abaixo da mediana de saída do seu grupo.
_Avoid_: Barganha, achado, oferta, "bom negócio garantido"

**Margem bruta estimada**:
Mediana de saída do grupo menos o preço do particular, em R$ e em %. Não desconta preparo nem km.
_Avoid_: Lucro, margem (sem qualificador), desconto FIPE

**Lista de alvos**:
Os modelos com melhor giro em cada UF, cujos anúncios de particular são coletados.
_Avoid_: Watchlist, top modelos

**Varredura direcionada**:
Coleta de anúncios de particular buscando só os modelos da lista de alvos, em vez do mercado inteiro.
_Avoid_: Scrap completo, crawl
