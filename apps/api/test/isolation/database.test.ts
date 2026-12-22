import pg from 'pg';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { assertSafeAppRole } from '../../src/db/pools';
import { getPools } from '../../src/db/pools';
import { tenants } from '../../src/db/schema';
import { withPlatform } from '../../src/db/withPlatform';
import { withTenant } from '../../src/db/withTenant';
import { audit } from '../../src/lib/audit';
import { pgError } from '../../src/lib/errors';
import { createTestTenant, ensurePools, ownerPool, ownerQuery, testConfig, type TestTenant } from '../helpers';
import { createFixtures } from '../helpers/fixtures';

let a: TestTenant;
let b: TestTenant;
let tenantTables: string[];
let raw: pg.Client;

/** tenant_id'si olmayan tablolar (tenants ayrıca politikalıdır). */
const NO_TENANT_COLUMN = ['plans', 'platform_admins', 'platform_sessions', 'schema_migrations', 'tenants'];
const PLATFORM_TABLES = [
  'audit_logs', 'billing_payments', 'invoices', 'password_reset_tokens', 'plans', 'platform_admins', 'platform_sessions',
  'refresh_tokens', 'subscriptions', 'tenant_settings', 'tenants', 'users',
];

beforeAll(async () => {
  // Havuzda tek bağlantı: test 5 aynı bağlantının yeniden kullanımını sınar.
  ensurePools(1);
  [a, b] = [await createTestTenant(), await createTestTenant()];
  await createFixtures(a);
  await createFixtures(b);
  tenantTables = (
    await ownerQuery<{ t: string }>(
      `select table_name t from information_schema.columns where table_schema='public' and column_name='tenant_id' order by 1`,
    )
  ).map((r) => r.t);
  raw = new pg.Client({ connectionString: testConfig().DATABASE_URL_APP });
  await raw.connect();
});
afterAll(async () => raw.end());

/** A bağlamında tek ifade çalıştırır, her zaman geri alır; pg hata kodunu döndürür. */
async function asTenant(tenantId: string, text: string, params: unknown[] = []) {
  await raw.query('BEGIN');
  try {
    await raw.query(`select set_config('app.tenant_id', $1, true)`, [tenantId]);
    const res = await raw.query(text, params);
    return { code: null as string | null, rowCount: res.rowCount ?? 0 };
  } catch (err) {
    return { code: (err as { code: string }).code, rowCount: 0 };
  } finally {
    await raw.query('ROLLBACK');
  }
}

describe('1. katalog', () => {
  it('tenant_id olan her tabloda RLS ve sofra_app politikası var', async () => {
    expect(tenantTables.length).toBe(29);
    const rows = await ownerQuery<{ t: string; rls: boolean; forced: boolean; qual: string | null; chk: string | null }>(
      `select c.relname t, c.relrowsecurity rls, c.relforcerowsecurity forced, p.qual, p.with_check chk
       from pg_class c left join pg_policies p on p.tablename = c.relname and 'sofra_app' = any(p.roles)
       where c.relnamespace = 'public'::regnamespace and c.relname = any($1)`,
      [[...tenantTables, 'tenants']],
    );
    expect(rows).toHaveLength(tenantTables.length + 1);
    for (const r of rows) {
      expect(r.rls, r.t).toBe(true);
      expect(r.forced, r.t).toBe(false);
      expect(r.qual, r.t).toContain('app_tenant_id()');
      expect(r.chk, r.t).toContain('app_tenant_id()');
    }
  });

  it('tenant_id olmayan tablolar izin listesinde', async () => {
    const all = await ownerQuery<{ t: string }>(
      `select table_name t from information_schema.tables where table_schema='public' and table_type='BASE TABLE'`,
    );
    expect(all.map((r) => r.t).filter((t) => !tenantTables.includes(t)).sort()).toEqual(NO_TENANT_COLUMN);
  });

  it('sofra_platform yalnızca platform tablolarına erişir; sofra_app güvenli', async () => {
    const granted = await ownerQuery<{ t: string }>(
      `select c.relname t from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','m')
       and has_table_privilege('sofra_platform', c.oid, 'SELECT,INSERT,UPDATE,DELETE') order by 1`,
    );
    expect(granted.map((r) => r.t)).toEqual(PLATFORM_TABLES);
    const priv = await ownerQuery<{ ok: boolean }>(
      `select (has_table_privilege('sofra_app','audit_logs','UPDATE,DELETE')
            or has_table_privilege('sofra_app','stock_movements','UPDATE,DELETE')
            or has_table_privilege('sofra_app','subscriptions','INSERT,UPDATE,DELETE')
            or has_table_privilege('sofra_app','invoices','INSERT,UPDATE,DELETE')
            or has_table_privilege('sofra_app','billing_payments','INSERT,UPDATE,DELETE')
            or has_table_privilege('sofra_app','tenants','INSERT,UPDATE,DELETE')
            or has_table_privilege('sofra_app','plans','INSERT,UPDATE,DELETE')
            or has_table_privilege('sofra_app','platform_admins','SELECT')
            or has_table_privilege('sofra_app','platform_sessions','SELECT')) ok`,
    );
    expect(priv[0]!.ok).toBe(false);
    await expect(assertSafeAppRole()).resolves.toBeUndefined();
  });
});

describe('2. bağlamsız sorgu', () => {
  it('her tabloda 0 satır (sahip bağlantısında veri var)', async () => {
    for (const t of [...tenantTables, 'tenants']) {
      expect((await ownerQuery(`select 1 from ${t} limit 1`)).length, `${t} fikstürü`).toBe(1);
      expect((await raw.query(`select 1 from ${t}`)).rowCount, t).toBe(0);
    }
  });
});

describe('3. A bağlamında B verisine yazılamaz', () => {
  it('B tenant_id ile INSERT her tabloda reddedilir', async () => {
    for (const t of tenantTables) {
      const [row] = await ownerQuery<{ j: object }>(`select to_jsonb(src) j from ${t} src where src.tenant_id=$1 limit 1`, [b.id]);
      const res = await asTenant(a.id, `insert into ${t} select * from jsonb_populate_record(null::${t}, $1)`, [row!.j]);
      expect(res.code, t).toBe('42501');
    }
  });
  it('kendi satırını B’ye taşıyamaz; B satırını güncelleyemez/silemez', async () => {
    for (const t of tenantTables) {
      expect((await asTenant(a.id, `update ${t} set tenant_id = $1`, [b.id])).code, t).toBe('42501');
      const upd = await asTenant(a.id, `update ${t} set tenant_id = tenant_id where tenant_id = $1`, [b.id]);
      expect(upd.code === '42501' || upd.rowCount === 0, `${t} update`).toBe(true);
      const del = await asTenant(a.id, `delete from ${t} where tenant_id = $1`, [b.id]);
      expect(del.code === '42501' || del.rowCount === 0, `${t} delete`).toBe(true);
    }
  });
  it('B kiracısının tenants satırı görünmez', async () => {
    expect((await asTenant(a.id, 'select 1 from tenants where id = $1', [b.id])).rowCount).toBe(0);
    expect((await asTenant(a.id, `update tenants set name = 'x' where id = $1`, [b.id])).rowCount).toBe(0);
  });
});

describe('platform denetim kaydı ve zaman hassasiyeti', () => {
  it('kiracısız denetim kaydını yalnızca platform yazar/okur', async () => {
    await withPlatform((tx) => audit(tx, { tenantId: null, actor: { type: 'platform' }, action: 'plan.updated' }));
    const insert = `insert into audit_logs (id, tenant_id, actor_type, action) values (gen_random_uuid(), null, 'system', 'x')`;
    expect((await asTenant(a.id, insert)).code).toBe('42501');
    expect((await asTenant(a.id, 'select 1 from audit_logs where tenant_id is null')).rowCount).toBe(0);
  });
  it('tüm zaman kolonları milisaniye (JS Date ile kayıpsız gidiş dönüş)', async () => {
    const rows = await ownerQuery(
      `select table_name, column_name from information_schema.columns where table_schema='public'
       and data_type='timestamp with time zone' and datetime_precision <> 3 and table_name <> 'schema_migrations'`,
    );
    expect(rows).toEqual([]);
  });
  it('kiracı silinince tüm verisi FK hatası olmadan silinir', async () => {
    const c = await createTestTenant();
    await createFixtures(c);
    await withPlatform((tx) => tx.delete(tenants).where(eq(tenants.id, c.id)));
    for (const t of tenantTables) expect(await ownerQuery(`select 1 from ${t} where tenant_id=$1`, [c.id]), t).toEqual([]);
  });
});

describe('4. kiracılar arası FK verilemez', () => {
  it('tüm kiracı içi FK’ler bileşik ve B kaydına başvuru 23503', async () => {
    const fks = await ownerQuery<{ name: string; child: string; parent: string; cols: string[]; refs: string[] }>(
      `select con.conname name, c.relname child, p.relname parent,
         (select array_agg(a.attname::text order by k.ord) from unnest(con.conkey) with ordinality k(n,ord)
            join pg_attribute a on a.attrelid=con.conrelid and a.attnum=k.n) cols,
         (select array_agg(a.attname::text order by k.ord) from unnest(con.confkey) with ordinality k(n,ord)
            join pg_attribute a on a.attrelid=con.confrelid and a.attnum=k.n) refs
       from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_class p on p.oid=con.confrelid
       where con.contype='f' and con.connamespace='public'::regnamespace`,
    );
    const inner = fks.filter((f) => tenantTables.includes(f.parent));
    expect(inner.length).toBeGreaterThan(25);
    for (const f of inner) {
      expect(f.cols[0], f.name).toBe('tenant_id');
      expect(f.cols, f.name).toHaveLength(2);
      const col = f.cols[1]!;
      const [target] = await ownerQuery<{ v: string }>(`select ${f.refs[1]} v from ${f.parent} where tenant_id=$1 limit 1`, [b.id]);
      const client = await ownerPool().connect();
      try {
        await client.query('BEGIN');
        const res = await client
          .query(`update ${f.child} set ${col} = $1 where ctid = (select ctid from ${f.child} where tenant_id=$2 limit 1)`, [
            target!.v,
            a.id,
          ])
          .then(
            (r) => `güncellendi:${r.rowCount}`,
            (e: { code: string }) => e.code,
          );
        expect(res, f.name).toBe('23503');
      } finally {
        await client.query('ROLLBACK');
        client.release();
      }
    }
  });
  it('uygulama rolüyle de: A adisyonu B masasına bağlanamaz', async () => {
    const [table] = await ownerQuery<{ id: string }>('select id from dining_tables where tenant_id=$1', [b.id]);
    const res = await asTenant(a.id, 'update checks set table_id = $1', [table!.id]);
    expect(res.code).toBe('23503');
  });
});

describe('5. havuz sızıntısı', () => {
  it('tek bağlantıda A işlemi sonrası bağlamsız sorgu 0 satır, hata yok', async () => {
    const pool = getPools().app.pool;
    const pid = () => withTenant(a.id, null, async (tx) => (await tx.execute(sql`select pg_backend_pid() pid`)).rows[0]!.pid);
    const seen = await withTenant(a.id, null, async (tx) => (await tx.execute(sql`select * from sections`)).rows.length);
    expect(seen).toBe(1);
    const first = await pid();
    const after = await pool.query('select pg_backend_pid() pid, (select count(*) from sections)::int n');
    expect(after.rows[0]).toEqual({ pid: first, n: 0 });

    const failed = await withTenant(a.id, null, async (tx) => {
      await tx.execute(sql`select 1/0`);
    }).catch((e: unknown) => pgError(e)?.code);
    expect(failed).toBe('22012');
    expect((await pool.query('select count(*)::int n from sections')).rows[0]).toEqual({ n: 0 });
  });
});
