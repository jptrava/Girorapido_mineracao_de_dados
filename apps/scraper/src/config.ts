// ============================================================
// Configuração — parsing e validação do input
// ============================================================

import { readFileSync, existsSync } from "fs";
import { resolve } from "path";
import type { ScraperInput } from "./types.js";

const DEFAULTS: ScraperInput = {
  state: "SP",
  maxPrice: 80000,
  minPrice: null,
  maxItems: null,
  sellerType: "PJ",
  displayOrder: 1,
  fetchDetailForPublishedAt: true,
  detailConcurrency: 3,
  detailDelayMs: 500,
  backendUrl: null,
  redisUrl: null,
  redisStreamKey: "girorapido:events",
  proxyUrls: [],
};

/**
 * Carrega a configuração do scraper.
 * Prioridade: Apify Input > input.json local > defaults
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
  if (process.env.BACKEND_URL) {
    config.backendUrl = process.env.BACKEND_URL;
  }
  if (process.env.REDIS_URL) {
    config.redisUrl = process.env.REDIS_URL;
  }
  if (process.env.REDIS_STREAM_KEY) {
    config.redisStreamKey = process.env.REDIS_STREAM_KEY;
  }
  if (process.env.PROXY_URLS) {
    config.proxyUrls = process.env.PROXY_URLS.split(",").filter(Boolean);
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
