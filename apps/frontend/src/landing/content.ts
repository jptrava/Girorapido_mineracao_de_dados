/**
 * Conteúdo comercial da landing page.
 *
 * DEPOIMENTOS são MOCKS: pessoas e falas ilustrativas.
 * Para alterar preço ou benefícios do plano, edite apenas este arquivo; landing e
 * cadastro leem daqui. Nada aqui vem do backend.
 */

export interface Plan {
  name: string;
  /** Preço mensal em reais. */
  monthlyPrice: number;
  summary: string;
  benefits: string[];
}

/** Plano único: sem limite de estados ou cidades. */
export const PLAN: Plan = {
  name: 'GiroRápido',
  monthlyPrice: 99.9,
  summary: 'Acesso completo ao ranking de giro do mercado.',
  benefits: [
    'Ranking de giro por estado e cidade',
    'Filtros de preço, marca e giro',
    'Matriz preço × dias de pátio',
    'Detalhe por modelo com anúncios ativos',
  ],
};

export function formatMonthlyPrice(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export interface Review {
  quote: string;
  name: string;
  role: string;
  place: string;
}

/** Depoimentos fictícios. Pessoas e falas não existem; substituir por relatos reais. */
export const REVIEWS: Review[] = [
  {
    quote:
      'Eu comprava SUV grande pelo preço e ele ficava dois meses parado. Hoje olho o tempo de pátio antes do lance.',
    name: 'Rogério Albuquerque',
    role: 'Comprador de revenda multimarcas',
    place: 'Ribeirão Preto, SP',
  },
  {
    quote: 'Abro no celular antes de fechar negócio. Em dois minutos sei se o modelo gira na minha cidade.',
    name: 'Juliana Menezes',
    role: 'Sócia de revenda',
    place: 'Londrina, PR',
  },
  {
    quote: 'O filtro por faixa de preço mostrou que o problema do nosso estoque era o tíquete, não a marca.',
    name: 'Cláudio Furtado',
    role: 'Gerente de estoque',
    place: 'Goiânia, GO',
  },
];

/** Linhas da prévia do produto. Segmentos genéricos com números fictícios. */
export const PREVIEW_ROWS = [
  { segment: 'Hatch 1.0 flex', days: 12, price: 64900, status: 'fast' },
  { segment: 'SUV compacto turbo', days: 17, price: 118500, status: 'fast' },
  { segment: 'Sedã médio automático', days: 24, price: 97300, status: 'normal' },
  { segment: 'Hatch premium automático', days: 19, price: 89900, status: 'normal' },
  { segment: 'Picape média diesel', days: 31, price: 189900, status: 'slow' },
  { segment: 'Minivan 7 lugares', days: 46, price: 79900, status: 'slow' },
] as const;
