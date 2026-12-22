import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../src/config';
import * as s from '../../../src/db/schema';
import { withPlatform } from '../../../src/db/withPlatform';
import { hashPassword } from '../../../src/lib/password';
import type { App } from '../../../src/types';
import { createTestApp, createTestTenant, ownerQuery, testConfig } from '../../helpers';

const ADMIN = { email: 'acan@platform.test', password: 'platform-parola-1' };
let app: App;
let cookie: string;
let planId: string;

const headers = () => ({ host: 'admin.localhost', origin: 'http://admin.localhost', cookie });
const create = (payload: object, extra: Record<string, string> = {}) =>
  app.inject({ method: 'POST', url: '/api/v1/platform/tenants', payload, headers: { ...headers(), ...extra } });
const body = (slug: string, extra: object = {}) => ({
  businessName: 'Panel Lokantası', slug, name: 'Ayşe Sahip', email: 'ayse@ornek.test', phone: '0532 123 45 67',
  planId, trialDays: 10, ...extra,
});
const login = (slug: string, password: string) =>
  app.inject({
    method: 'POST', url: '/api/v1/auth/login', headers: { host: `${slug}.localhost`, 'x-client': 'android' },
    payload: { email: 'ayse@ornek.test', password },
  });

beforeAll(async () => {
  // Varsayılan yapılandırma: herkese açık kayıt kapalı.
  app = await createTestApp({ config: { ...testConfig(), PUBLIC_SIGNUP: false } });
  await createTestTenant(); // havuzları açar
  const passwordHash = await hashPassword(ADMIN.password);
  await withPlatform((tx) => tx.insert(s.platformAdmins).values({ id: uuidv7(), email: ADMIN.email, passwordHash, name: 'Açan' }));
  const res = await app.inject({ method: 'POST', url: '/api/v1/platform/auth/login', headers: { host: 'admin.localhost' }, payload: ADMIN });
  cookie = `sofra_pat=${res.cookies.find((c) => c.name === 'sofra_pat')!.value}`;
  const plans = await app.inject({ url: '/api/v1/platform/plans', headers: headers() });
  planId = (plans.json().data as { id: string; code: string }[]).find((p) => p.code === 'starter')!.id;
});
afterAll(() => app.close());

describe('herkese açık kayıt kapalı', () => {
  it('varsayılan kapalıdır; üretimde de ortam değişkeniyle açılır', () => {
    const env = {
      NODE_ENV: 'production', BASE_DOMAIN: 'sofra.example', DATABASE_URL_APP: 'postgres://a', DATABASE_URL_PLATFORM: 'postgres://b',
      JWT_SECRET: 'x'.repeat(40),
    };
    expect(loadConfig(env).PUBLIC_SIGNUP).toBe(false);
    expect(loadConfig({ ...env, PUBLIC_SIGNUP: '' }).PUBLIC_SIGNUP).toBe(false);
    expect(loadConfig({ ...env, PUBLIC_SIGNUP: 'false' }).PUBLIC_SIGNUP).toBe(false);
    expect(loadConfig({ ...env, PUBLIC_SIGNUP: 'true' }).PUBLIC_SIGNUP).toBe(true);
  });

  it('POST /public/signup 403, işletme açılmaz; /meta bildirir', async () => {
    const payload = { businessName: 'X', slug: 'kapali-kayit', name: 'Y', email: 'y@example.com', phone: '05321234567', password: 'uzun-bir-parola', acceptTerms: true };
    for (const p of [payload, {}]) {
      const res = await app.inject({ method: 'POST', url: '/api/v1/public/signup', headers: { host: 'localhost' }, payload: p });
      expect(res.statusCode, res.body).toBe(403);
      expect(res.json().error).toMatchObject({ code: 'SIGNUP_DISABLED', message: expect.stringContaining('kayıt kapalı') });
    }
    expect(await ownerQuery('select 1 from tenants where slug = $1', ['kapali-kayit'])).toHaveLength(0);
    const meta = await app.inject({ url: '/api/v1/meta', headers: { host: 'localhost' } });
    expect(meta.json().publicSignup).toBe(false);
  });
});

describe('panelden işletme açma', () => {
  it('geçici şifre bir kez döner; sahip girer ve değiştirmek zorundadır; denetim kaydı şifresizdir', async () => {
    const res = await create(body('panel-lokanta'));
    expect(res.statusCode, res.body).toBe(201);
    const { id, temporaryPassword } = res.json() as { id: string; temporaryPassword: string };
    expect(res.json()).toMatchObject({ slug: 'panel-lokanta', email: 'ayse@ornek.test', loginUrl: expect.stringContaining('panel-lokanta.localhost') });
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(10);
    expect(res.headers['cache-control']).toBe('no-store');

    const detail = (await app.inject({ url: `/api/v1/platform/tenants/${id}`, headers: headers() })).json();
    expect(detail).toMatchObject({
      tenant: { status: 'trialing', isTrial: true, planCode: 'starter' },
      subscription: { daysLeft: 10 },
      owner: { name: 'Ayşe Sahip' },
      phone: '+905321234567',
      invoices: [],
    });

    const session = await login('panel-lokanta', temporaryPassword);
    expect(session.statusCode, session.body).toBe(200);
    expect(session.json().user).toMatchObject({ role: 'owner', mustChangePassword: true });
    const blocked = await app.inject({
      url: '/api/v1/settings',
      headers: { host: 'panel-lokanta.localhost', authorization: `Bearer ${session.json().accessToken}` },
    });
    expect(blocked.json().error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const logs = await ownerQuery<{ action: string; actor_type: string; data: unknown }>(
      'select action, actor_type, data from audit_logs where tenant_id = $1 order by created_at', [id],
    );
    expect(logs[0]).toMatchObject({ action: 'tenant.created', actor_type: 'platform', data: { plan: 'starter', trialDays: 10 } });
    expect(JSON.stringify(logs)).not.toContain(temporaryPassword);
  });

  it('denemesiz: ödeme bekler ve ilk fatura hemen açılır', async () => {
    const res = await create(body('denemesiz-lokanta', { trialDays: 0 }));
    expect(res.statusCode, res.body).toBe(201);
    const detail = (await app.inject({ url: `/api/v1/platform/tenants/${res.json().id}`, headers: headers() })).json();
    expect(detail.tenant).toMatchObject({ status: 'past_due', isTrial: false });
    expect(detail.subscription.access).toBe('full');
    expect(detail.invoices).toHaveLength(1);
    expect(detail.invoices[0].status).toBe('open');
  });

  it('yinelenen adres 409; eşzamanlı iki istekten biri açar', async () => {
    const results = await Promise.all([create(body('cift-istek')), create(body('cift-istek'))]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 409]);
    const again = await create(body('cift-istek'));
    expect(again.json().error.code).toBe('SLUG_TAKEN');
    expect(again.body).not.toContain('temporaryPassword');
    const rows = await ownerQuery(
      `select 1 from users u join tenants t on t.id = u.tenant_id where t.slug = 'cift-istek'`,
    );
    expect(rows).toHaveLength(1);
  });

  it('geçersiz girdi, bilinmeyen plan, oturumsuz, başka Origin ve host reddedilir', async () => {
    expect((await create(body('admin'))).statusCode).toBe(400);
    expect((await create(body('gecersiz', { trialDays: 91 }))).statusCode).toBe(400);
    expect((await create(body('gecersiz', { planId: uuidv7() }))).json().error.code).toBe('INVALID_REFERENCE');
    expect((await create(body('gecersiz'), { origin: 'http://kotu.localhost' })).json().error.code).toBe('ORIGIN_MISMATCH');
    expect((await create(body('gecersiz'), { cookie: '' })).statusCode).toBe(401);
    expect((await create(body('gecersiz'), { host: 'gecersiz.localhost', origin: 'http://gecersiz.localhost' })).statusCode).toBe(404);
    expect(await ownerQuery(`select 1 from tenants where slug = 'gecersiz'`)).toHaveLength(0);
  });
});
