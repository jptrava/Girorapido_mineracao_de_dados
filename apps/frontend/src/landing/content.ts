/**
 * Conteúdo comercial da landing page.
 *
 * PLANOS e DEPOIMENTOS são MOCKS: valores, limites e falas ilustrativos.
 * Para alterar preços ou benefícios, edite apenas este arquivo; landing e
 * cadastro leem daqui. Nada aqui vem do backend.
 */

export type PlanId = 'essencial' | 'revenda' | 'rede';

export interface Plan {
  id: PlanId;
  name: string;
  /** Preço mensal em reais (mock). */
  monthlyPrice: number;
  summary: string;
  benefits: string[];
  featured?: boolean;
}

export const PLANS: Plan[] = [
  {
    id: 'essencial',
    name: 'Essencial',
    monthlyPrice: 149,
    summary: 'Para quem compra numa única praça.',
    benefits: [
      'Ranking de giro em 1 estado',
      'Filtros de preço, marca e giro',
      'Detalhe por modelo com anúncios ativos',
    ],
  },
  {
    id: 'revenda',
    name: 'Revenda',
    monthlyPrice: 299,
    summary: 'Para revendas que compram fora da cidade.',
    benefits: [
      'Ranking de giro em até 3 estados',
      'Recorte por cidade',
      'Matriz preço × dias de pátio',
      'Tudo do Essencial',
    ],
    featured: true,
  },
  {
    id: 'rede',
    name: 'Rede',
    monthlyPrice: 549,
    summary: 'Para grupos com lojas em vários estados.',
    benefits: ['Todos os estados', 'Recorte por cidade', 'Tudo do plano Revenda'],
  },
];

export const DEFAULT_PLAN: PlanId = 'revenda';

export function findPlan(id: string | null | undefined): Plan | undefined {
  return PLANS.find((plan) => plan.id === id);
}

export function formatMonthlyPrice(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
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
  { segment: 'Picape média diesel', days: 31, price: 189900, status: 'slow' },
  { segment: 'Minivan 7 lugares', days: 46, price: 79900, status: 'slow' },
] as const;
