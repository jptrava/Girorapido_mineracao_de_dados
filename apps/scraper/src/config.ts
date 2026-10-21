// ============================================================
// Configuração — parsing e validação do input
// Suporta input.json, Apify Actor input e flags CLI
// ============================================================

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import type { ScraperInput } from "./types.js";

const DEFAULTS: ScraperInput = {
  state: "SP",
  maxPrice: 170000,
  minPrice: 0,
  maxItems: null,
  sellerType: "PJ",
  displayOrder: 1,
  fetchDetailForPublishedAt: true,
  detailConcurrency: 3,
  detailDelayMs: 500,
  redisUrl: null,
  redisStreamKey: "girorapido:events",
  proxyUrls: [],
  priceSliceStep: 5000,
  autoSubdivideOverLimit: false,
  earlyExitOnZeroCount: true,
};

/**
 * Carrega a configuração do scraper.
 * Prioridade: defaults < input.json < apifyInput < variáveis de ambiente < flags CLI
 */
export async function loadConfig(
  apifyInput?: Partial<ScraperInput> | null
): Promise<ScraperInput> {
  let fileInput: Partial<ScraperInput> = {};

  // Tentar ler input.json local (para self-hosted)
  const inputPath = resolve(process.cwd(), "input.json");
  if (existsSync(inputPath)) {
    try {
      const raw = readFileSync(inputPath, "utf-8");
      fileInput = JSON.parse(raw);
    } catch {
      // Ignora erro de parsing
    }
  }

  // Merge: defaults < input.json < apifyInput
  const config: ScraperInput = {
    ...DEFAULTS,
    ...fileInput,
    ...(apifyInput || {}),
  };

  // Sobrescrever com variáveis de ambiente se definidas
  if (process.env.REDIS_URL) {
    config.redisUrl = process.env.REDIS_URL;
  }
  if (process.env.REDIS_STREAM_KEY) {
    config.redisStreamKey = process.env.REDIS_STREAM_KEY;
  }
  if (process.env.PROXY_URLS) {
    config.proxyUrls = process.env.PROXY_URLS.split(",").filter(Boolean);
  }

  // Flags CLI (ex: --from-price=30000, --to-price=90000, --reset-checkpoint)
  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--from-price=") || arg.startsWith("--min-price=")) {
      const val = parseInt(arg.split("=")[1], 10);
      if (!isNaN(val)) {
        config.minPrice = val;
        config.fromPrice = val;
      }
    } else if (arg.startsWith("--to-price=") || arg.startsWith("--max-price=")) {
      const val = parseInt(arg.split("=")[1], 10);
      if (!isNaN(val)) {
        config.maxPrice = val;
        config.toPrice = val;
      }
    } else if (arg.startsWith("--step=") || arg.startsWith("--price-slice-step=")) {
      const val = parseInt(arg.split("=")[1], 10);
      if (!isNaN(val) && val > 0) {
        config.priceSliceStep = val;
      }
    } else if (arg.startsWith("--single-slice=")) {
      config.singleSlice = arg.split("=")[1];
    } else if (arg === "--reset-checkpoint") {
      config.resetCheckpoint = true;
    } else if (arg === "--no-early-exit") {
      config.earlyExitOnZeroCount = false;
    } else if (arg === "--auto-subdivide") {
      config.autoSubdivideOverLimit = true;
    }
  }

  // Normalização de proxy: aceita array ou string única ("proxyUrls" ou "proxyUrl")
  if (typeof config.proxyUrls === "string") {
    config.proxyUrls = [(config.proxyUrls as unknown as string).trim()].filter(Boolean);
  } else if ((fileInput as Record<string, unknown>).proxyUrl && typeof (fileInput as Record<string, unknown>).proxyUrl === "string") {
    config.proxyUrls = [((fileInput as Record<string, unknown>).proxyUrl as string).trim()].filter(Boolean);
  }

  // Validações
  if (config.maxPrice <= 0) {
    throw new Error("maxPrice deve ser maior que 0");
  }
  if (
    config.sellerType !== "PJ" &&
    config.sellerType !== "PF" &&
    config.sellerType !== "ALL"
  ) {
    throw new Error('sellerType deve ser "PJ", "PF" ou "ALL"');
  }

  return config;
}
