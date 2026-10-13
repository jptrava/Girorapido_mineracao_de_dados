import { createCheckout } from './api';
import type { RegisterRequest } from '../types';

/**
 * Fronteira de pagamento: pede ao backend a sessão do Stripe Checkout e devolve a URL.
 * A conta só é criada pelo webhook do Stripe depois do pagamento; o frontend nunca libera acesso
 * e nenhuma chave do Stripe fica aqui.
 */
export async function startCheckout(credentials: RegisterRequest): Promise<string> {
  return createCheckout(credentials);
}
