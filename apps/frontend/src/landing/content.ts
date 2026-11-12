/**
 * Conteúdo comercial da landing page.
 *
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
  summary: 'O que sai mais rápido e as oportunidades de compra, num só lugar.',
  benefits: [
    'Os carros que saem mais rápido, por estado e por cidade',
    'Oportunidades de compra de particular com a margem calculada',
    'Todos os estados, sem limite de consultas',
    'Cancele quando quiser',
  ],
};

export function formatMonthlyPrice(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
