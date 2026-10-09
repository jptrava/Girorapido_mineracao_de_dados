import type { PlanId } from '../landing/content';

/**
 * Fronteira de pagamento.
 *
 * Estado atual: o backend NÃO possui endpoint de checkout, cobrança ou
 * integração com Stripe. Por isso `startCheckout` sempre responde
 * `unavailable` e nenhuma cobrança é simulada.
 *
 * Ponto de integração futuro (único lugar a mudar no frontend):
 *   1. Backend expõe um endpoint autenticado que cria a Checkout Session no
 *      Stripe com a secret key do servidor e devolve a URL da sessão.
 *   2. Esta função chama esse endpoint com o `planId` e retorna
 *      `{ kind: 'redirect', url }`; a página de cadastro já redireciona.
 *   3. A confirmação do pagamento vem do webhook do Stripe no backend,
 *      nunca do frontend. Nenhuma chave do Stripe fica no frontend.
 */
export type CheckoutResult = { kind: 'redirect'; url: string } | { kind: 'unavailable' };

export async function startCheckout(_planId: PlanId): Promise<CheckoutResult> {
  return { kind: 'unavailable' };
}
