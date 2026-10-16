// ============================================================
// Entry point para execução CLI do Enriquecedor de Datas
// Uso: npm run enrich:dates [--limit=50]
// ============================================================

import { loadConfig } from "../config.js";
import { runDateEnricher } from "./date-enricher.js";
import { log } from "../utils/logger.js";

async function main(): Promise<void> {
  const config = await loadConfig();

  // Argumento CLI opcional --limit=<number>
  const limitArg = process.argv.find((a) => a.startsWith("--limit="));
  const limit = limitArg ? parseInt(limitArg.split("=")[1], 10) : 100;

  await runDateEnricher(config, limit);
}

main().catch((err) => {
  log.error("Erro fatal no enriquecedor de datas", { error: (err as Error).message });
  process.exit(1);
});
