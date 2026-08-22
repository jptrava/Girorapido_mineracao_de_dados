using System;

namespace GiroRapido.Application.Common.Services;

/// <summary>
/// Calcula a distância de edição (Levenshtein) entre duas strings.
/// Utilizado pelo VehicleNormalizerService para fuzzy matching de marcas
/// com tolerância a erros de digitação (ex: "VOLKSVAGEN" → "VOLKSWAGEN").
/// </summary>
public static class LevenshteinHelper
{
    /// <summary>
    /// Retorna o número mínimo de inserções, remoções ou substituições
    /// necessárias para transformar <paramref name="source"/> em <paramref name="target"/>.
    /// </summary>
    public static int Calculate(string source, string target)
    {
        if (string.IsNullOrEmpty(source))
            return string.IsNullOrEmpty(target) ? 0 : target.Length;

        if (string.IsNullOrEmpty(target))
            return source.Length;

        var sourceLen = source.Length;
        var targetLen = target.Length;

        // Usa apenas duas linhas da matriz para economizar memória
        var previousRow = new int[targetLen + 1];
        var currentRow = new int[targetLen + 1];

        for (var j = 0; j <= targetLen; j++)
            previousRow[j] = j;

        for (var i = 1; i <= sourceLen; i++)
        {
            currentRow[0] = i;

            for (var j = 1; j <= targetLen; j++)
            {
                var cost = source[i - 1] == target[j - 1] ? 0 : 1;

                currentRow[j] = Math.Min(
                    Math.Min(
                        currentRow[j - 1] + 1,      // inserção
                        previousRow[j] + 1),         // remoção
                    previousRow[j - 1] + cost);      // substituição
            }

            // Troca as linhas
            (previousRow, currentRow) = (currentRow, previousRow);
        }

        return previousRow[targetLen];
    }
}
