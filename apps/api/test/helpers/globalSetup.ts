import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { ownerDatabaseUrl } from '../../src/config';
import { migrate } from '../../src/db/migrate';

declare module 'vitest' {
  export interface ProvidedContext {
    dbName: string;
  }
}

const withDb = (url: string, db: string) => {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
};

/** Süreç başına rastgele adlı test DB'si; sonunda silinir. Önce `npm run db:setup`. */
export default async function setup(project: TestProject) {
  const name = `sofra_test_${randomBytes(5).toString('hex')}`;
  const owner = ownerDatabaseUrl();
  const admin = async (sql: string) => {
    const client = new pg.Client({ connectionString: withDb(owner, 'postgres') });
    await client.connect();
    try {
      await client.query(sql);
    } finally {
      await client.end();
    }
  };
  await admin(`CREATE DATABASE ${name} TEMPLATE template0 ENCODING 'UTF8'`);
  try {
    await migrate(withDb(owner, name), fileURLToPath(new URL('../../migrations', import.meta.url)));
  } catch (err) {
    await admin(`DROP DATABASE ${name} WITH (FORCE)`);
    throw err;
  }
  project.provide('dbName', name);
  return async () => admin(`DROP DATABASE ${name} WITH (FORCE)`);
}
