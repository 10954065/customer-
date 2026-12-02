import { sql } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * Two connection pools:
 *
 * - `getDb()` (DATABASE_URL) connects as the runtime role, which is subject to
 *   PostgreSQL row-level security. ALL tenant-scoped work must go through
 *   `withTenant()`, which sets `app.tenant_id` for the transaction.
 *
 * - `getAdminDb()` (DATABASE_ADMIN_URL) connects as the owner role and bypasses
 *   RLS. It is reserved for platform administration, webhook tenant
 *   resolution and cross-tenant scheduling scans.
 */

export type Database = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbOrTx = Database | Tx;

const globalForDb = globalThis as unknown as {
  __clAppPool?: Pool;
  __clAdminPool?: Pool;
};

function requireUrl(name: "DATABASE_URL" | "DATABASE_ADMIN_URL"): string {
  const url = process.env[name];
  if (!url) throw new Error(`${name} is not configured`);
  return url;
}

function appPool(): Pool {
  if (!globalForDb.__clAppPool) {
    globalForDb.__clAppPool = new Pool({
      connectionString: requireUrl("DATABASE_URL"),
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForDb.__clAppPool;
}

function adminPool(): Pool {
  if (!globalForDb.__clAdminPool) {
    globalForDb.__clAdminPool = new Pool({
      connectionString: requireUrl("DATABASE_ADMIN_URL"),
      max: Number(process.env.DATABASE_ADMIN_POOL_MAX ?? 4),
      idleTimeoutMillis: 30_000,
    });
  }
  return globalForDb.__clAdminPool;
}

let _db: Database | null = null;
let _adminDb: Database | null = null;

/** Runtime (RLS-enforced) database. Global tables only; use withTenant() for tenant data. */
export function getDb(): Database {
  if (!_db) _db = drizzle(appPool(), { schema });
  return _db;
}

/** Owner connection that bypasses RLS. Platform admin & cross-tenant scheduling only. */
export function getAdminDb(): Database {
  if (!_adminDb) _adminDb = drizzle(adminPool(), { schema });
  return _adminDb;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Run `fn` inside a transaction whose row-level-security context is bound to
 * `tenantId`. The tenant id must come from a verified server-side membership,
 * never from client input.
 */
export async function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!UUID_RE.test(tenantId)) throw new Error("withTenant: invalid tenant id");
  return getDb().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}

export async function closeDbPools(): Promise<void> {
  await Promise.all([globalForDb.__clAppPool?.end(), globalForDb.__clAdminPool?.end()]);
  globalForDb.__clAppPool = undefined;
  globalForDb.__clAdminPool = undefined;
  _db = null;
  _adminDb = null;
}

export { schema };
