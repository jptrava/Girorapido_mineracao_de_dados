// ============================================================
// Output JSON — salvar resultados em arquivo local
// ============================================================

import { writeFileSync, existsSync, mkdirSync } from "fs";
import { resolve } from "path";
import { log } from "../utils/logger.js";
import type { ScrapedVehicle } from "../types.js";

const DATA_DIR = resolve(process.cwd(), "data");

/**
 * Salva os veículos coletados em um arquivo JSON local.
 *
 * Arquivo: data/{timestamp}_{state}_{count}.json
 */
export function saveToJson(
  vehicles: ScrapedVehicle[],
  state: string | null
): string {
  if (!existsSync(DATA_DIR)) {
    mkdirSync(DATA_DIR, { recursive: true });
  }

  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .substring(0, 19);
  const stateLabel = state || "BR";
  const filename = `${timestamp}_${stateLabel}_${vehicles.length}.json`;
  const filepath = resolve(DATA_DIR, filename);

  try {
    writeFileSync(filepath, JSON.stringify(vehicles, null, 2), "utf-8");
    log.info(`JSON salvo: ${filepath}`, { count: vehicles.length });
    return filepath;
  } catch (err) {
    log.warn(`Não foi possível salvar backup local em JSON (${filepath}): ` + ((err as Error).message || String(err)));
    return "";
  }
}
