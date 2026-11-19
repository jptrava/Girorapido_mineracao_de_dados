import { useEffect, useState } from 'react';
import { getSubscription } from './api';

/**
 * Se a conta acessa Oportunidades (plano Ultimate ativo ou admin). null = ainda consultando.
 * Só afeta a UI (cadeado): quem barra de verdade é o backend (403 em /ranking/opportunities).
 */
export function useOpportunitiesAccess(): boolean | null {
  const [access, setAccess] = useState<boolean | null>(null);
  useEffect(() => {
    let isCurrent = true;
    getSubscription()
      .then((subscription) => { if (isCurrent) setAccess(subscription.opportunities); })
      // Sem resposta, trata como bloqueado: nunca libera na dúvida.
      .catch(() => { if (isCurrent) setAccess(false); });
    return () => { isCurrent = false; };
  }, []);
  return access;
}
