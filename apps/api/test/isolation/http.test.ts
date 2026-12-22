import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import * as shared from '@sofra/shared';
import { z } from 'zod';
import { diningTables } from '../../src/db/schema';
import { withTenant } from '../../src/db/withTenant';
import { found } from '../../src/lib/errors';
import { requireTenant, type App } from '../../src/types';
import { createTestApp, createTestTenant, loginAs, ownerQuery, type Session } from '../helpers';
import { createFixtures, type Fixtures } from '../helpers/fixtures';
import { sample } from '../helpers/sample';
import { scopedRoutes, walkForLeaks } from './walker';

let a: Session;
let b: Fixtures;

beforeAll(async () => {
  const app = await createTestApp();
  const [ta, tb] = [await createTestTenant(), await createTestTenant()];
  a = await loginAs(app, ta, 'owner');
  await createFixtures(ta);
  b = await createFixtures(tb);
  await app.close();
});

const probe = (leaky: boolean) => async (api: App) => {
  api.get(
    '/tables/:id/__probe',
    {
      config: { permission: 'floor.read' },
      schema: { operationId: 'probe', tags: ['test'], params: shared.idParams, response: { 200: z.object({ label: z.string() }) } },
    },
    async (req) => {
      if (leaky) return found((await ownerQuery<{ label: string }>('select label from dining_tables where id = $1', [req.params.id]))[0]);
      const rows = await withTenant(requireTenant(req).id, null, (tx) =>
        tx.select().from(diningTables).where(eq(diningTables.id, req.params.id)),
      );
      return found(rows[0]);
    },
  );
};

describe('6. HTTP: B kimliği A oturumuyla 404', () => {
  it('kayıtlı tüm :id rotaları', async () => {
    const app = await createTestApp();
    expect(await walkForLeaks(app, a, b)).toEqual([]);
    await app.close();
  });

  it('yürüyüş sızdıran rotayı yakalar, sızdırmayanı geçirir', async () => {
    const safe = await createTestApp({ extraRoutes: probe(false) });
    expect(scopedRoutes(safe.routeRegistry).map((r) => r.url)).toContain('/api/v1/tables/:id/__probe');
    expect(await walkForLeaks(safe, a, b)).toEqual([]);
    await safe.close();

    const leaky = await createTestApp({ extraRoutes: probe(true) });
    const leaks = await walkForLeaks(leaky, a, b);
    expect(leaks).toHaveLength(1);
    expect(leaks[0]!.problem).toContain('404 yerine 200');
    await leaky.close();
  });

  it('yürüyüşün örnek üreticisi tüm istek sözleşmelerini geçer', () => {
    const schemas = Object.entries(shared).filter(([name, v]) => /(Body|Query)$/.test(name) && v instanceof z.ZodType);
    expect(schemas.length).toBeGreaterThan(60);
    const failed = schemas
      .map(([name, schema]) => [name, (schema as z.ZodType).safeParse(sample(schema))] as const)
      .filter(([, r]) => !r.success)
      .map(([name, r]) => `${name}: ${r.error?.message}`);
    expect(failed).toEqual([]);
  });
});
