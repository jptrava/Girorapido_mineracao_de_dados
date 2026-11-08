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

/** Linhas da prévia do produto. Modelos reais do mercado brasileiro com números fictícios. */
export const PREVIEW_ROWS = [
  { segment: 'Chevrolet Onix 1.0', days: 11, price: 72900, status: 'fast' },
  { segment: 'Hyundai HB20 1.0', days: 13, price: 66900, status: 'fast' },
  { segment: 'Renault Kwid Zen', days: 16, price: 52900, status: 'fast' },
  { segment: 'Volkswagen T-Cross 200 TSI', days: 21, price: 118900, status: 'normal' },
  { segment: 'Toyota Corolla XEi', days: 26, price: 129900, status: 'normal' },
  { segment: 'Chevrolet Spin 7 lugares', days: 38, price: 84900, status: 'slow' },
] as const;
