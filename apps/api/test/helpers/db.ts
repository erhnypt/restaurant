import pg from 'pg';
import { loadConfig, ownerDatabaseUrl } from '../../src/config';
import { initPools } from '../../src/db/pools';

let owner: pg.Pool | null = null;

/** Tablo sahibi bağlantısı: RLS'i atlar. Yalnızca test doğrulaması/hazırlığı için. */
export function ownerPool(): pg.Pool {
  owner ??= new pg.Pool({ connectionString: ownerDatabaseUrl(), max: 3 });
  return owner;
}

export async function ownerQuery<T extends pg.QueryResultRow = Record<string, unknown>>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  return (await ownerPool().query<T>(sql, params)).rows;
}

export async function closeOwner(): Promise<void> {
  const current = owner;
  owner = null;
  await current?.end();
}

export const testConfig = () => loadConfig({ ...process.env, LOG_LEVEL: 'silent' });

export function ensurePools(max?: number): void {
  const c = testConfig();
  initPools({ appUrl: c.DATABASE_URL_APP, platformUrl: c.DATABASE_URL_PLATFORM, max });
}
