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

export interface ActivePrivateListing {
  /** listId da OLX (é o externalId do evento). */
  externalId: string;
  originalUrl: string;
  lastSeenAt: Date;
}

/** Anúncios ACTIVE de alvos da semana: o que o verificador confere pela URL. */
export async function getActivePrivateListings(limit?: number): Promise<ActivePrivateListing[]> {
  const result = await getDbPool().query<ActivePrivateListing>(
    `
    SELECT l.external_id  AS "externalId",
           l.original_url AS "originalUrl",
           l.last_seen_at AS "lastSeenAt"
      FROM private_listings l
     WHERE l.status = 'ACTIVE'
       AND EXISTS (SELECT 1 FROM private_targets t
                    WHERE t.state = l.state AND t.normalized_model = l.normalized_model
                      AND t.vehicle_year = l.vehicle_year)
     ORDER BY l.last_seen_at
     ${limit ? "LIMIT $1" : ""}
    `,
    limit ? [limit] : []
  );
  return result.rows;
}
