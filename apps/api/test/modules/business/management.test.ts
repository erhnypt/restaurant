import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../../../src/config';
import type { App } from '../../../src/types';
import {
  createTestApp, createTestTenant, ensurePools, injectAs, loginAs, ownerQuery, testConfig, type Session,
} from '../../helpers';

let app: App;
beforeAll(async () => {
  app = await createTestApp({ config: { ...testConfig(), PUBLIC_SIGNUP: true } });
  ensurePools();
});
afterAll(() => app.close());

const newUser = (session: Session, n: number, role = 'waiter') =>
  injectAs(app, session, { method: 'POST', url: '/users', payload: { email: `yeni${n}@x.test`, name: `Yeni ${n}`, role } });

describe('kayıt', () => {
  it('kayıt → giriş uçtan uca', async () => {
    const host = 'localhost';
    const body = {
      businessName: 'Örnek Lokanta', slug: 'ornek-lokanta', name: 'Ali Veli', email: 'ali@ornek.test',
      phone: '0532 123 45 67', password: 'cok-gizli-parola', acceptTerms: true,
    };
    const available = () => app.inject({ url: '/api/v1/public/slug-available?slug=ornek-lokanta', headers: { host } });
    expect((await available()).json()).toEqual({ slug: 'ornek-lokanta', available: true });

    const res = await app.inject({ method: 'POST', url: '/api/v1/public/signup', headers: { host }, payload: body });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ slug: 'ornek-lokanta', loginUrl: expect.stringContaining('ornek-lokanta.localhost') });
    expect((await available()).json().reason).toBe('taken');

    const again = await app.inject({ method: 'POST', url: '/api/v1/public/signup', headers: { host }, payload: body });
    expect(again.json().error.code).toBe('SLUG_TAKEN');

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { host: 'ornek-lokanta.localhost', 'x-client': 'android' },
      payload: { email: body.email, password: body.password },
    });
    expect(login.statusCode, login.body).toBe(200);
    const me = await app.inject({
      url: '/api/v1/me',
      headers: { host: 'ornek-lokanta.localhost', authorization: `Bearer ${login.json().accessToken}` },
    });
    expect(me.json()).toMatchObject({
      user: { role: 'owner' },
      settings: { phone: '+905321234567' },
      subscription: { status: 'trialing', planCode: 'pro', daysLeft: 14 },
    });
    expect((await app.inject({ url: '/api/v1/public/plans', headers: { host } })).json().data).toHaveLength(3);
    const tenant = await app.inject({ url: '/api/v1/public/tenants/ornek-lokanta', headers: { host: 'api.localhost' } });
    expect(tenant.json()).toEqual({ slug: 'ornek-lokanta', name: 'Örnek Lokanta' });
  });
});

describe('kayıt hız sınırı', () => {
  it('IP başına 5/saat; üretimde ortam değişkeni gevşetemez', async () => {
    const send = () => app.inject({
      method: 'POST', url: '/api/v1/public/signup', headers: { host: 'localhost' }, remoteAddress: '10.9.9.9',
      payload: { businessName: 'X', slug: 'hiz-siniri', name: 'Y', email: 'y@example.com', phone: '05321234567', password: 'uzun-bir-parola', acceptTerms: true },
    });
    for (let i = 0; i < 5; i++) expect((await send()).statusCode).not.toBe(429);
    expect((await send()).statusCode).toBe(429);

    const env = {
      NODE_ENV: 'production', BASE_DOMAIN: 'sofra.example', DATABASE_URL_APP: 'postgres://a', DATABASE_URL_PLATFORM: 'postgres://b',
      JWT_SECRET: 'x'.repeat(40), SIGNUP_LIMIT_PER_HOUR: '1000',
    };
    expect(loadConfig(env).SIGNUP_LIMIT_PER_HOUR).toBe(5);
    expect(loadConfig({ ...env, NODE_ENV: 'development' }).SIGNUP_LIMIT_PER_HOUR).toBe(1000);
  });
});

describe('kullanıcılar', () => {
  it('plan sınırı 403; pasifleştirme sınırı açar, yeniden etkinleştirme denetlenir', async () => {
    const t = await createTestTenant({ planCode: 'starter' }); // 5 kullanıcı dolu
    const owner = await loginAs(app, t);
    const full = await newUser(owner, 1);
    expect(full.statusCode).toBe(403);
    expect(full.json().error.code).toBe('PLAN_LIMIT_REACHED');

    const off = await injectAs(app, owner, { method: 'PATCH', url: `/users/${t.users.kitchen.id}`, payload: { isActive: false } });
    expect(off.statusCode, off.body).toBe(200);
    const results = await Promise.all([newUser(owner, 2), newUser(owner, 3)]);
    expect(results.map((r) => r.statusCode).sort()).toEqual([201, 403]);
    const created = results.find((r) => r.statusCode === 201)!.json();
    expect(created.temporaryPassword.length).toBeGreaterThanOrEqual(10);
    expect(created.user.mustChangePassword).toBe(true);
    const on = await injectAs(app, owner, { method: 'PATCH', url: `/users/${t.users.kitchen.id}`, payload: { isActive: true } });
    expect(on.statusCode).toBe(403);
  });

  it('pasifleştirilen kullanıcının oturumu düşer; son owner korunur; manager owner’a dokunamaz', async () => {
    const t = await createTestTenant();
    const owner = await loginAs(app, t);
    const manager = await loginAs(app, t, 'manager');
    const waiter = await loginAs(app, t, 'waiter');
    const patch = (who: Session, id: string, payload: object) =>
      injectAs(app, who, { method: 'PATCH', url: `/users/${id}`, payload });

    expect((await patch(manager, t.users.owner.id, { name: 'x' })).statusCode).toBe(403);
    expect((await newUser(manager, 9, 'owner')).statusCode).toBe(403);
    expect((await patch(owner, t.users.owner.id, { role: 'manager' })).json().error.code).toBe('LAST_OWNER');
    expect((await patch(owner, t.users.owner.id, { isActive: false })).statusCode).toBe(409);
    expect((await injectAs(app, waiter, { url: '/users' })).statusCode).toBe(403);

    const reset = await injectAs(app, manager, { method: 'POST', url: `/users/${t.users.waiter.id}/reset-password` });
    expect(reset.statusCode, reset.body).toBe(200);
    expect(reset.json().resetUrl).toContain('/sifre-belirle?token=');
    expect((await injectAs(app, waiter, { url: '/me' })).statusCode).toBe(401);

    const cashier = await loginAs(app, t, 'cashier');
    expect((await patch(owner, t.users.cashier.id, { isActive: false })).statusCode).toBe(200);
    expect((await injectAs(app, cashier, { url: '/me' })).statusCode).toBe(401);
    expect((await injectAs(app, owner, { method: 'DELETE', url: `/users/${t.users.kitchen.id}` })).statusCode).toBe(204);
  });
});

describe('personel, vardiya, ayarlar', () => {
  it('çakışma 409, haftayı kopyala, geçmişi olan pasifleşir; ücret denetime yazılmaz', async () => {
    const t = await createTestTenant();
    const owner = await loginAs(app, t);
    const post = (url: string, payload: object) => injectAs(app, owner, { method: 'POST', url, payload });
    const staff = await post('/staff', { name: 'Can', department: 'bar', hourlyWage: 12345 });
    expect(staff.statusCode, staff.body).toBe(201);
    const staffId = staff.json().id;
    const shift = { staffId, startsAt: '2025-03-03T09:00:00+03:00', endsAt: '2025-03-03T17:00:00+03:00' };
    expect((await post('/shifts', shift)).statusCode).toBe(201);
    expect((await post('/shifts', shift)).json().error.code).toBe('SHIFT_OVERLAP');

    const week = { fromWeekStart: '2025-03-03', toWeekStart: '2025-03-10' };
    expect((await post('/shifts/copy-week', week)).json()).toEqual({ created: 1, skipped: 0 });
    expect((await post('/shifts/copy-week', week)).json()).toEqual({ created: 0, skipped: 1 });
    const list = await injectAs(app, await loginAs(app, t, 'waiter'), { url: '/shifts?from=2025-03-10&to=2025-03-16' });
    expect(list.json().data).toMatchObject([{ staffName: 'Can', startsAt: '2025-03-10T06:00:00.000Z' }]);
    expect((await injectAs(app, await loginAs(app, t, 'waiter'), { url: '/staff' })).statusCode).toBe(403);

    expect((await injectAs(app, owner, { method: 'DELETE', url: `/staff/${staffId}` })).statusCode).toBe(204);
    expect((await injectAs(app, owner, { url: '/staff' })).json().data[0]).toMatchObject({ id: staffId, isActive: false });
    const logs = await ownerQuery('select data from audit_logs where tenant_id = $1', [t.id]);
    expect(JSON.stringify(logs)).not.toContain('12345');
  });

  it('ayarlar güncellenir ve ad anında yansır', async () => {
    const t = await createTestTenant();
    const owner = await loginAs(app, t);
    await injectAs(app, owner, { url: '/me' });
    const res = await injectAs(app, owner, {
      method: 'PATCH',
      url: '/settings',
      payload: { name: 'Yeni İsim', coversGoal: 80, address: '', openingHours: { mon: [{ open: '12:00', close: '23:00' }] } },
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ name: 'Yeni İsim', coversGoal: 80, address: null, timezone: 'Europe/Istanbul' });
    expect((await injectAs(app, owner, { url: '/me' })).json().tenant.name).toBe('Yeni İsim');
  });
});
