import { afterAll, inject } from 'vitest';
import { loadConfig, ownerDatabaseUrl } from '../../src/config';
import { closePools } from '../../src/db/pools';
import { closeOwner } from './db';

const name = inject('dbName');
const point = (url: string) => {
  const u = new URL(url);
  u.pathname = `/${name}`;
  return u.toString();
};

process.env.NODE_ENV = 'test';
const config = loadConfig();
process.env.DATABASE_URL_OWNER = point(ownerDatabaseUrl());
process.env.DATABASE_URL_APP = point(config.DATABASE_URL_APP);
process.env.DATABASE_URL_PLATFORM = point(config.DATABASE_URL_PLATFORM);

afterAll(async () => {
  await closeOwner();
  await closePools();
});
