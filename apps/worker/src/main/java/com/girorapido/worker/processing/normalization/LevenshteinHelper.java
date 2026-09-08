package com.girorapido.worker.processing.normalization;

/**
 * Utilitário de distância de Levenshtein — lógica pura, sem dependências externas.
 *
 * <p>Usa dois arrays de linha (rolling arrays) em vez de uma matriz completa,
 * reduzindo o uso de memória de O(m*n) para O(n).
 */
final class LevenshteinHelper {

    private LevenshteinHelper() {}

    /**
     * Calcula a distância de edição (inserções, deleções, substituições) entre dois strings.
     *
     * @param a primeiro string (não nulo)
     * @param b segundo string (não nulo)
     * @return número mínimo de edições para transformar {@code a} em {@code b}
     */
    static int distance(String a, String b) {
        if (a == null || b == null) {
            throw new IllegalArgumentException("Inputs must not be null");
        }

        // Optimização: garante que o array menor fique em 'b' (reduz memória)
        if (a.length() < b.length()) {
            String tmp = a; a = b; b = tmp;
        }

        int m = a.length();
        int n = b.length();

        int[] prev = new int[n + 1];
        int[] curr = new int[n + 1];

        for (int j = 0; j <= n; j++) prev[j] = j;

        for (int i = 1; i <= m; i++) {
            curr[0] = i;
            for (int j = 1; j <= n; j++) {
                int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
                curr[j] = Math.min(
                        Math.min(prev[j] + 1, curr[j - 1] + 1),
                        prev[j - 1] + cost
                );
            }
            // Troca os arrays para a próxima iteração (evita alocação)
            int[] tmp = prev; prev = curr; curr = tmp;
        }

        return prev[n];
    }

    /**
     * Calcula a similaridade normalizada entre dois strings no intervalo [0.0, 1.0].
     *
     * <p>1.0 = strings idênticas; 0.0 = completamente diferentes.
     *
     * @param a primeiro string (não nulo)
     * @param b segundo string (não nulo)
     * @return score de similaridade em [0.0, 1.0]
     */
    static double similarity(String a, String b) {
        if (a.isEmpty() && b.isEmpty()) return 1.0;
        int maxLen = Math.max(a.length(), b.length());
        return 1.0 - (double) distance(a, b) / maxLen;
    }
}
