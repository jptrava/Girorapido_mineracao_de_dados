// ============================================================
// Conexão e Operações no PostgreSQL para o Verificador de Status
// ============================================================

import pg from "pg";
import { log } from "../utils/logger.js";

const { Pool } = pg;

export interface ActiveListing {
  id: string;
  externalId: string;
  portal: string;
  originalUrl: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
}

let pool: pg.Pool | null = null;

/**
 * Connection string completa do PostgreSQL (DATABASE_URL).
 */
export function getDatabaseConnectionString(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL não definida (ex.: postgresql://user:pass@host:5432/db)");
  }
  return url;
}

/**
 * Obtém ou inicializa o pool de conexões do PostgreSQL.
 */
export function getDbPool(): pg.Pool {
  if (!pool) {
    const connectionString = getDatabaseConnectionString();
    pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on("error", (err) => {
      log.error("Erro inesperado no pool do PostgreSQL", { error: err.message });
    });
  }
  return pool;
}

/**
 * Busca todos os anúncios ativos no banco que possuam URL original preenchida.
 * Ordena por last_seen_at ascendente (os que estão há mais tempo sem checagem primeiro).
 */
export async function getActiveListings(limit?: number): Promise<ActiveListing[]> {
  const db = getDbPool();
  let query = `
    SELECT 
      id, 
      external_id AS "externalId", 
      portal, 
      original_url AS "originalUrl", 
      first_seen_at AS "firstSeenAt", 
      last_seen_at AS "lastSeenAt"
    FROM listings 
    WHERE status = 'ACTIVE' 
      AND original_url IS NOT NULL 
      AND original_url != ''
    ORDER BY last_seen_at ASC
  `;

  const values: unknown[] = [];
  if (limit && limit > 0) {
    query += ` LIMIT $1`;
    values.push(limit);
  }

  const result = await db.query<ActiveListing>(query, values);
  return result.rows;
}

/**
 * Atualiza o anúncio como SOLD com o timestamp exato de venda.
 */
export async function updateListingSold(id: string, soldAt: Date = new Date()): Promise<void> {
  const db = getDbPool();
  await db.query(
    `UPDATE listings SET status = 'SOLD', sold_at = $1 WHERE id = $2`,
    [soldAt, id]
  );
}

/**
 * Atualiza o last_seen_at do anúncio ativo como heartbeat de confirmação.
 */
export async function updateListingLastSeen(id: string, seenAt: Date = new Date()): Promise<void> {
  const db = getDbPool();
  await db.query(
    `UPDATE listings SET last_seen_at = $1 WHERE id = $2`,
    [seenAt, id]
  );
}

/**
 * Encerra o pool de conexões.
 */
export async function closeDbPool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
