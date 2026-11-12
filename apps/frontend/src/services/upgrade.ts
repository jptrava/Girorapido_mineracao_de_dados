import { createUpgradeSession } from './api';

/**
 * Abre a página de upgrade do Stripe em outra aba. A aba é aberta já no clique (antes do await),
 * senão o bloqueador de pop-up a barra; ela recebe a URL quando o backend responde.
 */
export async function openUpgradeTab(): Promise<void> {
  const tab = window.open('', '_blank');
  try {
    const url = await createUpgradeSession();
    if (tab) tab.location.href = url;
    else window.location.assign(url);
  } catch (error) {
    tab?.close();
    throw error;
  }
}
