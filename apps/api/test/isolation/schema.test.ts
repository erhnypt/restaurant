import { getTableName, is } from 'drizzle-orm';
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from '../../src/db/schema';
import { ownerQuery } from '../helpers';

const normalize = (type: string) =>
  type
    .replace('timestamp with time zone', 'timestamptz')
    .replace('integer', 'int4')
    .replace('bigint', 'int8')
    .replace('boolean', 'bool')
    .replace(/^numeric\(12, ?3\)$/, 'numeric(12,3)')
    .replace('text[]', '_text');

describe('Drizzle şeması ↔ veritabanı', () => {
  it('tablolar, kolonlar, tipler ve nullability aynı', async () => {
    const actual = await ownerQuery<{ t: string; c: string; type: string; nullable: boolean }>(`
      select table_name t, column_name c,
        case when udt_name = 'numeric' then 'numeric(' || numeric_precision || ',' || numeric_scale || ')' else udt_name end as type,
        is_nullable = 'YES' as nullable
      from information_schema.columns where table_schema = 'public' and table_name <> 'schema_migrations'`);
    const db = actual.map((r) => `${r.t}.${r.c} ${r.type} ${r.nullable ? 'null' : 'not null'}`).sort();

    const orm = Object.values(schema)
      .filter((v) => is(v, PgTable))
      .flatMap((table) => {
        const cfg = getTableConfig(table as PgTable);
        const pk = cfg.primaryKeys.flatMap((p) => p.columns.map((c) => c.name));
        return cfg.columns.map((c) => {
          const nullable = !c.notNull && !c.primary && !pk.includes(c.name);
          return `${getTableName(table as PgTable)}.${c.name} ${normalize(c.getSQLType())} ${nullable ? 'null' : 'not null'}`;
        });
      })
      .sort();
    expect(orm).toEqual(db);
  });
});
