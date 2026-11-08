// ============================================================
// Leitura dos alvos da semana (private_targets) no PostgreSQL
// O scraper só LÊ o banco; quem escreve é o worker (PrivateTargetsJob).
// ============================================================

import { getDbPool } from "../checker/db.js";

export interface PrivateTarget {
  state: string;
  /** Marca + modelo canônicos (ex.: VOLKSWAGEN POLO). */
  normalizedModel: string;
  vehicleYear: number;
  rank: number;
  /** A lista foi calculada nesta semana (desde segunda 00:00)? Senão o PrivateTargetsJob ainda não rodou. */
  currentWeek: boolean;
}

export async function getPrivateTargets(): Promise<PrivateTarget[]> {
  const result = await getDbPool().query<PrivateTarget>(`
    SELECT state,
           normalized_model AS "normalizedModel",
           vehicle_year     AS "vehicleYear",
           rank,
           selected_at >= date_trunc('week', now()) AS "currentWeek"
      FROM private_targets
     ORDER BY state, rank
  `);
  return result.rows;
}
