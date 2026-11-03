#!/usr/bin/env node
// ============================================================
// CLI — Verificador Ativo de Status dos Anúncios
// ============================================================

import { runStatusChecker } from "./orchestrator.js";
import { log } from "../utils/logger.js";

async function main() {
  console.log("\n╔══════════════════════════════════════════════════════════════╗");
  console.log("║    ⚡ GiroRápido — Verificador Ativo de Status dos Anúncios   ║");
  console.log("╚══════════════════════════════════════════════════════════════╝\n");

  try {
    const summary = await runStatusChecker();

    console.log("\n══════════════════════════════════════════════════════════════");
    console.log("                    RESUMO DA EXECUÇÃO                        ");
    console.log("══════════════════════════════════════════════════════════════");
    console.log(` Modo:                   ${summary.dryRun ? "🔍 SIMULAÇÃO (DRY-RUN - nenhum evento publicado)" : "📨 PRODUÇÃO (eventos publicados no Redis Stream)"}`);
    console.log(` Total Ativos no Banco:  ${summary.total}`);
    console.log(` ⏭️ Pulados (vistos 24h):  ${summary.skipped}`);
    console.log(` ✅ Confirmados Ativos:   ${summary.active}`);
    console.log(` 🛒 Marcados como SOLD:   ${summary.sold}`);
    console.log(` 🔁 Recuperados (repesc.): ${summary.recovered}`);
    console.log(` ⚠️ Erros / Bloqueios:    ${summary.errors}`);
    console.log(` ⏱️ Tempo Decorrido:      ${summary.durationSeconds}s`);
    console.log("══════════════════════════════════════════════════════════════\n");

    process.exit(0);
  } catch (error) {
    const err = error as Error;
    console.error("\n❌ ERRO FATAL NA EXECUÇÃO DO VERIFICADOR:");
    console.error(err.message);
    if (err.stack) {
      console.error(err.stack);
    }
    process.exit(1);
  }
}

main();
