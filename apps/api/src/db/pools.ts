/**
 * Bağlantı havuzları. Kiracı modülleri bu dosyayı import EDEMEZ (lint kuralı);
 * yalnızca `withTenant` / `withPlatform` üzerinden DB'ye erişilir.
 */
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

// int8 ve numeric → Number; date → 'YYYY-MM-DD' metni.
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => Number(v));
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface PoolOptions {
  appUrl: string;
  platformUrl: string;
  max?: number;
}

interface Pools {
  app: { pool: pg.Pool; db: Db };
  platform: { pool: pg.Pool; db: Db };
  appUrl: string;
}

let pools: Pools | null = null;

function make(connectionString: string, max: number) {
  const pool = new pg.Pool({ connectionString, max });
  // Boştaki bağlantı koparsa süreç ölmesin.
  pool.on('error', (err) => console.error('pg pool error', err.message));
  return { pool, db: drizzle(pool, { schema }) };
}

/** Bağlantılar tembel açılır; çevrimdışı kullanım (openapi) DB gerektirmez. */
export function initPools(opts: PoolOptions): void {
  if (pools) return;
  const max = opts.max ?? 10;
  pools = { app: make(opts.appUrl, max), platform: make(opts.platformUrl, Math.min(max, 5)), appUrl: opts.appUrl };
}

export function getPools(): Pools {
  if (!pools) throw new Error('initPools çağrılmadı.');
  return pools;
}

export async function closePools(): Promise<void> {
  const current = pools;
  pools = null;
  if (current) await Promise.all([current.app.pool.end(), current.platform.pool.end()]);
}

/** API açılışında: sofra_app RLS'i atlayabiliyorsa başlama. */
export async function assertSafeAppRole(): Promise<void> {
  const { rows } = await getPools().app.pool.query<{ super: boolean; bypass: boolean; owns: boolean }>(`
    SELECT r.rolsuper AS super, r.rolbypassrls AS bypass,
           EXISTS (SELECT 1 FROM pg_tables t WHERE t.schemaname = 'public'
                   AND pg_has_role(current_user, t.tableowner, 'MEMBER')) AS owns
    FROM pg_roles r WHERE r.rolname = current_user`);
  const r = rows[0];
  if (!r || r.super || r.bypass || r.owns) {
    throw new Error('DATABASE_URL_APP rolü superuser, BYPASSRLS veya tablo sahibi olamaz.');
  }
}
