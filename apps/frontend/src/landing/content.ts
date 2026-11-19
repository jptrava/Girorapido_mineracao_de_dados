/**
 * Conteúdo comercial da landing page.
 *
 * Para alterar preço ou benefícios dos planos, edite apenas este arquivo; landing e
 * cadastro leem daqui. Nada aqui vem do backend.
 */

import type { PlanId } from '../types';

export interface Plan {
  name: string;
  /** Preço mensal em reais. */
  monthlyPrice: number;
  summary: string;
  benefits: string[];
}

const STANDARD_BENEFITS = [
  'Ranking de giro por estado e cidade',
  'Filtros de preço, marca e giro',
  'Matriz preço × dias de pátio',
  'Detalhe por modelo com anúncios ativos',
];

/** Dois planos, sem limite de estados ou cidades. As chaves são as do enum Plan do backend. */
export const PLANS: Record<PlanId, Plan> = {
  STANDARD: {
    name: 'Padrão',
    monthlyPrice: 99,
    summary: 'Ranking de giro do mercado.',
    benefits: STANDARD_BENEFITS,
  },
  ULTIMATE: {
    name: 'Ultimate',
    monthlyPrice: 249,
    summary: 'Dashboard completo, com as oportunidades de compra de particular.',
    benefits: ['Tudo do plano Padrão', 'Aba Oportunidades: anúncios de particular abaixo da FIPE (OLX)'],
  },
};

/** Valor da query ?plano= (usada pelos botões da landing) → plano. Desconhecido = Padrão. */
export function planFromParam(param: string | null): PlanId {
  return param?.toLowerCase() === 'ultimate' ? 'ULTIMATE' : 'STANDARD';
}

export function formatMonthlyPrice(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
