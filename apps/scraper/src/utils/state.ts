// ============================================================
// Utilitário de Estado — extração de sigla de UF
// ============================================================

/**
 * Extrai a sigla de 2 letras do estado a partir de texto livre.
 *
 * Exemplos:
 *   "São Paulo (SP)" → "SP"
 *   "SP" → "SP"
 *   "Rio de Janeiro" → "RI" (fallback: primeiras 2 letras)
 */
export function extractStateAbbr(state: string): string {
  if (!state) return "";

  // Tenta extrair sigla entre parênteses: "São Paulo (SP)"
  const match = state.match(/\(([A-Z]{2})\)/);
  if (match) return match[1];

  // Se já for uma sigla de 2 letras
  if (/^[A-Z]{2}$/.test(state)) return state;

  // Fallback: primeiras 2 letras em maiúscula
  return state.substring(0, 2).toUpperCase();
}
