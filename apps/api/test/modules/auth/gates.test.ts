import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { v7 as uuidv7 } from 'uuid';
import { sections } from '../../../src/db/schema';
import { withTenant } from '../../../src/db/withTenant';
import { AppError } from '../../../src/lib/errors';
import { runIdempotent } from '../../../src/plugins/idempotency';
import { requireTenant, type App } from '../../../src/types';
import {
  createTestApp, createTestTenant, daysFromNow, injectAs, loginAs, ownerQuery, setSubscription, type Session,
} from '../../helpers';

const ok = z.object({ ok: z.boolean() });
const probes = async (api: App) => {
  const schema = (operationId: string) => ({ operationId, tags: ['test'], response: { 200: ok } });
  api.get('/__probe', { config: { permission: 'floor.read' }, schema: schema('pGet') }, async () => ({ ok: true }));
  api.post('/__probe', { config: { permission: 'floor.edit' }, schema: schema('pPost') }, async () => ({ ok: true }));
  api.get('/__probe/inv', { config: { permission: 'floor.read', feature: 'inventory' }, schema: schema('pInv') }, async () => ({ ok: true }));
  api.get('/exports/__probe', { config: { permission: 'floor.read' }, schema: schema('pExp') }, async () => ({ ok: true }));
  api.post(
    '/__probe/idem',
    {
      config: { permission: 'floor.edit', idempotent: true },
      schema: {
        operationId: 'pIdem',
        tags: ['test'],
        body: z.object({ name: z.string(), fail: z.boolean().optional() }),
        response: { 201: z.object({ id: z.string() }) },
      },
    },
    (req, reply) =>
      runIdempotent(req, reply, 201, async (tx) => {
        const id = uuidv7();
        await tx.insert(sections).values({ id, tenantId: requireTenant(req).id, name: req.body.name });
        // eşzamanlı isteklerin çakışması için işi uzat
        await tx.execute(sql`select pg_sleep(0.3)`);
        if (req.body.fail) throw new AppError('CONFLICT');
        return { id };
      }),
  );
};

let app: App;
let owner: Session;

beforeAll(async () => {
  app = await createTestApp({ extraRoutes: probes });
  owner = await loginAs(app, await createTestTenant(), 'owner');
});
afterAll(async () => app.close());

const count = async (name: string) =>
  (await ownerQuery<{ n: number }>('select count(*)::int n from sections where tenant_id=$1 and name=$2', [owner.tenant.id, name]))[0]!.n;

const idem = (key: string | false, name: string, extra: object = {}) =>
  injectAs(app, owner, { method: 'POST', url: '/__probe/idem', idempotencyKey: key, payload: { name, ...extra } });

describe('idempotency', () => {
  it('eşzamanlı iki istek tek kayıt üretir, aynı yanıtı alır', async () => {
    const key = randomUUID();
    const [x, y] = await Promise.all([idem(key, 'eszamanli'), idem(key, 'eszamanli')]);
    expect([x.statusCode, y.statusCode]).toEqual([201, 201]);
    expect(x.json()).toEqual(y.json());
    expect(await count('eszamanli')).toBe(1);
    const later = await idem(key, 'eszamanli');
    expect(later.statusCode).toBe(201);
    expect(later.json()).toEqual(x.json());
  });

  it('aynı anahtar farklı gövde 422', async () => {
    const key = randomUUID();
    expect((await idem(key, 'bir')).statusCode).toBe(201);
    const res = await idem(key, 'iki');
    expect(res.statusCode).toBe(422);
    expect(res.json().error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await count('iki')).toBe(0);
  });

  it('işlem hata verirse anahtar da geri alınır', async () => {
    const key = randomUUID();
    expect((await idem(key, 'hata', { fail: true })).statusCode).toBe(409);
    expect(await count('hata')).toBe(0);
    expect((await idem(key, 'hata')).statusCode).toBe(201);
    expect(await count('hata')).toBe(1);
  });

  it('48 saatten eski anahtar yeniden kullanılabilir', async () => {
    const key = randomUUID();
    await idem(key, 'eski');
    await ownerQuery(`update idempotency_keys set created_at = now() - interval '49 hours' where key=$1`, [key]);
    expect((await idem(key, 'yeni')).statusCode).toBe(201);
    expect(await count('yeni')).toBe(1);
  });

  it('başlık yoksa 400', async () => {
    const res = await idem(false, 'x');
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });
});

describe('izin ve abonelik kapısı', () => {
  const call = (s: Session, method: 'GET' | 'POST', url = '/__probe') => injectAs(app, s, { method, url });

  it('izin yoksa 403, oturum yoksa 401', async () => {
    const kitchen = await loginAs(app, owner.tenant, 'kitchen');
    const res = await call(kitchen, 'GET');
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FORBIDDEN');
    expect((await app.inject({ url: '/api/v1/__probe', headers: { host: owner.tenant.host } })).statusCode).toBe(401);
  });

  it('salt okunur: GET 200, POST 402; askıda hepsi 402; auth/me/exports açık; ödeme sonrası anında açılır', async () => {
    const s = await loginAs(app, await createTestTenant(), 'owner');
    await setSubscription(s.tenant, { paidThrough: daysFromNow(-10) });
    expect((await call(s, 'GET')).statusCode).toBe(200);
    const ro = await call(s, 'POST');
    expect(ro.statusCode).toBe(402);
    expect(ro.json().error.code).toBe('SUBSCRIPTION_READ_ONLY');

    await setSubscription(s.tenant, { paidThrough: daysFromNow(-30) });
    const off = await call(s, 'GET');
    expect(off.statusCode).toBe(402);
    expect(off.json().error.code).toBe('SUBSCRIPTION_SUSPENDED');
    expect((await call(s, 'GET', '/me')).json().subscription).toMatchObject({ status: 'suspended', access: 'none' });
    expect((await call(s, 'GET', '/exports/__probe')).statusCode).toBe(200);
    expect((await call(s, 'POST', '/auth/logout-all')).statusCode).toBe(200);

    await setSubscription(s.tenant, { paidThrough: daysFromNow(30) });
    expect((await call(await loginAs(app, s.tenant, 'owner'), 'POST')).statusCode).toBe(200);
  });

  it('planda olmayan özellik 403', async () => {
    const s = await loginAs(app, await createTestTenant({ planCode: 'starter' }), 'owner');
    const res = await call(s, 'GET', '/__probe/inv');
    expect(res.statusCode).toBe(403);
    expect(res.json().error.code).toBe('FEATURE_NOT_IN_PLAN');
    expect((await call(owner, 'GET', '/__probe/inv')).statusCode).toBe(200);
  });
});

describe('rota kuralları', () => {
  const schema = { operationId: 'bad', tags: ['test'], response: { 200: ok } };
  const boot = (register: (api: App) => void) => createTestApp({ extraRoutes: async (api) => register(api) });

  it('permission veya public bildirmeyen rota uygulamayı açtırmaz', async () => {
    await expect(boot((api) => api.get('/bad', { schema }, async () => ({ ok: true })))).rejects.toThrow(/permission veya config.public/);
  });
  it('idempotent olması gereken uç', async () => {
    await expect(
      boot((api) => api.post('/waitlist', { schema, config: { permission: 'floor.operate' } }, async () => ({ ok: true }))),
    ).rejects.toThrow(/idempotent zorunlu/);
  });
  it('public yalnızca izinli yollarda', async () => {
    const pub = { schema, config: { public: true } };
    await expect(boot((api) => api.get('/checks/acik', pub, async () => ({ ok: true })))).rejects.toThrow(/public yalnızca/);
    await expect(
      boot((api) => api.get('/platform/acik', { schema, config: { public: true, platform: true } }, async () => ({ ok: true }))),
    ).rejects.toThrow(/public yalnızca/);
  });
  it('operationId/response zorunlu; platform yolu platform:true', async () => {
    await expect(boot((api) => api.get('/bad', { config: { permission: 'authenticated' } }, async () => ({})))).rejects.toThrow(/operationId/);
    await expect(boot((api) => api.get('/platform/bad', { schema, config: { public: true } }, async () => ({ ok: true })))).rejects.toThrow(
      /platform:true/,
    );
  });
  it('operationId’ler benzersiz', async () => {
    const ids = Object.values(app.swagger().paths ?? {}).flatMap((p) =>
      Object.values(p as Record<string, { operationId?: string }>).map((o) => o.operationId),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('hata logu', () => {
  it('veritabanı hatasında sorgu parametreleri loglanmaz', async () => {
    const phone = '+905321112233';
    const logged: unknown[][] = [];
    const lapp = await createTestApp({
      extraRoutes: async (api) => {
        api.addHook('onRequest', async (req) => {
          req.log = { ...req.log, error: (...args: unknown[]) => void logged.push(args) } as unknown as typeof req.log;
        });
        api.get(
          '/__probe/db',
          { config: { permission: 'authenticated' }, schema: { operationId: 'pDb', tags: ['test'], response: { 200: ok } } },
          async (req) => {
            await withTenant(requireTenant(req).id, null, (tx) => tx.execute(sql`select ${phone}::text::uuid`));
            return { ok: true };
          },
        );
      },
    });
    const res = await injectAs(lapp, owner, { url: '/__probe/db' });
    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain(phone);
    expect(logged).toHaveLength(1);
    const text = JSON.stringify(logged);
    expect(text).toContain('22P02');
    expect(text).not.toContain(phone);
    await lapp.close();
  });
});

describe('platform oturumu', () => {
  it('yalnızca admin host’unda; geçerli çerez gerekir', async () => {
    const { createPlatformSession } = await import('../../../src/plugins/auth');
    const { platformAdmins } = await import('../../../src/db/schema');
    const { withPlatform } = await import('../../../src/db/withPlatform');
    const papp = await createTestApp({
      extraRoutes: async (api) => {
        api.get(
          '/platform/__probe',
          { config: { platform: true }, schema: { operationId: 'plat', tags: ['test'], response: { 200: ok } } },
          async () => ({ ok: true }),
        );
        api.post(
          '/platform/__probe',
          { config: { platform: true }, schema: { operationId: 'platPost', tags: ['test'], response: { 200: ok } } },
          async () => ({ ok: true }),
        );
      },
    });
    const adminId = uuidv7();
    await withPlatform((tx) => tx.insert(platformAdmins).values({ id: adminId, email: `${adminId}@x.test`, passwordHash: 'x', name: 'A' }));
    const token = await createPlatformSession(adminId);
    const get = (host: string, cookies: Record<string, string>) =>
      papp.inject({ url: '/api/v1/platform/__probe', headers: { host }, cookies });
    expect((await get('admin.localhost', { sofra_pat: token })).statusCode).toBe(200);
    expect((await get('admin.localhost', {})).statusCode).toBe(401);
    expect((await get('admin.localhost', { sofra_pat: 'uydurma' })).statusCode).toBe(401);
    expect((await get(owner.tenant.host, { sofra_pat: token })).statusCode).toBe(404);
    // Bearer başlığı platformda Origin denetimini atlatamaz
    const post = (headers: Record<string, string>) =>
      papp.inject({ method: 'POST', url: '/api/v1/platform/__probe', headers: { host: 'admin.localhost', ...headers }, cookies: { sofra_pat: token } });
    expect((await post({ authorization: 'Bearer x', origin: 'http://kotu.localhost' })).statusCode).toBe(403);
    expect((await post({ origin: 'http://admin.localhost' })).statusCode).toBe(200);
    await papp.close();
  });
});
