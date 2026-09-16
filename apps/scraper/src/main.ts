// ============================================================
// Entry Point — Detecta Apify vs Self-Hosted
// ============================================================

import { loadConfig } from "./config.js";
import { runScraper } from "./scraper/scraper.js";
import { log } from "./utils/logger.js";
import type { ScraperInput } from "./types.js";

const isApify = !!process.env.APIFY_IS_AT_HOME;

async function main(): Promise<void> {
  log.info("═══════════════════════════════════════════");
  log.info("  Giro Rápido — Scraper Webmotors v2.0");
  log.info(`  Modo: ${isApify ? "Apify Actor" : "Self-Hosted"}`);
  log.info("═══════════════════════════════════════════");

  let config: ScraperInput;

  if (isApify) {
    // ─── Modo Apify ───────────────────────────────────
    const { Actor } = await import("apify");
    await Actor.init();

    const apifyInput = (await Actor.getInput()) as Partial<ScraperInput> | null;
    config = await loadConfig(apifyInput);

    // No Apify, o proxy é gerenciado pelo SDK
    if (config.proxyUrls.length === 0) {
      try {
        const proxyConfig = await Actor.createProxyConfiguration({
          groups: ["RESIDENTIAL"],
          countryCode: "BR",
        });
        // Gerar algumas URLs de proxy do pool do Apify
        if (proxyConfig) {
          const proxyUrl = await proxyConfig.newUrl();
          if (proxyUrl) {
            config.proxyUrls = [proxyUrl];
          }
        }
      } catch (err) {
        log.warn("Não foi possível criar proxy do Apify, continuando sem proxy");
      }
    }

    const vehicles = await runScraper(config);

    // Salvar no dataset do Apify
    if (vehicles.length > 0 && process.env.DRY_RUN !== "true") {
      await Actor.pushData(vehicles);
      log.info(`${vehicles.length} veículos salvos no dataset do Apify`);
    }

    await Actor.exit();
  } else {
    // ─── Modo Self-Hosted ─────────────────────────────
    config = await loadConfig();
    await runScraper(config);
  }
}

// Executar
main().catch((error) => {
  log.error("Erro fatal no scraper", { error: (error as Error).message });
  process.exit(1);
});
