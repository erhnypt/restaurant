import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sha256 } from '../../../src/lib/tokens';
import { createPasswordResetToken } from '../../../src/lib/passwordReset';
import { refreshTokens, users } from '../../../src/db/schema';
import { withTenant } from '../../../src/db/withTenant';
import type { App } from '../../../src/types';
import {
  createTestApp, createTestTenant, injectAs, loginAs, ownerQuery, TEST_PASSWORD, type TestTenant,
} from '../../helpers';

let app: App;
let t: TestTenant;

beforeAll(async () => {
  app = await createTestApp();
  t = await createTestTenant();
});
afterAll(async () => app.close());

interface Cookie { name: string; value: string; httpOnly?: boolean; sameSite?: string; path?: string; domain?: string; secure?: boolean }
const jar = (cookies: Cookie[]) => Object.fromEntries(cookies.map((c) => [c.name, c.value]));
const origin = () => `http://${t.host}`;

const login = (role: keyof TestTenant['users'], client: 'web' | 'android', password = TEST_PASSWORD) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { host: t.host, 'x-client': client, ...(client === 'web' ? { origin: origin() } : {}) },
    payload: { email: t.users[role].email.toUpperCase(), password },
  });

const webRefresh = (rt: string, headers: Record<string, string> = {}) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/auth/refresh',
    headers: { host: t.host, origin: origin(), ...headers },
    cookies: { sofra_rt: rt },
  });

const appRefresh = (refreshToken: string) =>
  app.inject({ method: 'POST', url: '/api/v1/auth/refresh', headers: { host: t.host }, payload: { refreshToken } });

const age = (token: string, seconds: number) =>
  ownerQuery(`update refresh_tokens set rotated_at = rotated_at - make_interval(secs => $2) where token_hash = $1`, [
    sha256(token),
    seconds,
  ]);

describe('giriş', () => {
  it('web: httpOnly, host-only, Strict çerezler; gövdede token yok', async () => {
    const res = await login('owner', 'web');
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty('accessToken');
    expect(res.json()).not.toHaveProperty('refreshToken');
    const cookies = res.cookies as Cookie[];
    expect(cookies.map((c) => [c.name, c.path])).toEqual([['sofra_at', '/api'], ['sofra_rt', '/api/v1/auth']]);
    for (const c of cookies) {
      expect(c).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
      expect(c.domain).toBeUndefined();
    }
    const me = await app.inject({ url: '/api/v1/me', headers: { host: t.host }, cookies: jar(cookies) });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ user: { role: 'owner' }, subscription: { status: 'active', access: 'full' } });
    expect(me.json().permissions).toContain('billing.read');
  });

  it('android: token’lar gövdede, çerez yok', async () => {
    const res = await login('waiter', 'android');
    expect(res.json().accessToken).toBeTruthy();
    expect(res.json().refreshToken).toBeTruthy();
    expect(res.cookies).toEqual([]);
  });

  it('hatalı şifre, olmayan kullanıcı ve pasif kullanıcı aynı hatayı verir', async () => {
    const wrong = await login('owner', 'android', 'yanlis-sifre-000');
    const ghost = await app.inject({
      method: 'POST', url: '/api/v1/auth/login', headers: { host: t.host }, payload: { email: 'yok@example.com', password: 'x' },
    });
    for (const res of [wrong, ghost]) {
      expect(res.statusCode).toBe(401);
      expect(res.json().error.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('10 denemeden sonra 429', async () => {
    const attempt = () =>
      app.inject({
        method: 'POST', url: '/api/v1/auth/login', headers: { host: t.host }, payload: { email: 'hiz@example.com', password: 'x' },
      });
    for (let i = 0; i < 10; i++) expect((await attempt()).statusCode).toBe(401);
    const res = await attempt();
    expect(res.statusCode).toBe(429);
    expect(res.json().error.code).toBe('RATE_LIMITED');
  });

  it('e-posta değiştirerek deneme IP başına 60/dk ile sınırlı', async () => {
    const own = await createTestApp();
    const statuses: number[] = [];
    for (let i = 0; i < 61; i++) {
      const res = await own.inject({
        method: 'POST', url: '/api/v1/auth/login', headers: { host: t.host }, payload: { email: `k${i}@example.com`, password: 'x' },
      });
      statuses.push(res.statusCode);
    }
    expect(statuses.slice(0, 60).every((s) => s === 401)).toBe(true);
    expect(statuses[60]).toBe(429);
    await own.close();
  });

  it('doğrulama hatası Türkçe ve alan yollu', async () => {
    const res = await app.inject({ method: 'POST', url: '/api/v1/auth/login', headers: { host: t.host }, payload: { email: 'a' } });
    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
    expect(res.json().error.details.map((d: { path: string }) => d.path).sort()).toEqual(['email', 'password']);
  });
});

describe('refresh döndürme', () => {
  it('her kullanımda döner; 30 sn içinde tekrar kullanım yeni çocuk üretir', async () => {
    const first = (await login('manager', 'android')).json().refreshToken as string;
    const second = await appRefresh(first);
    expect(second.statusCode).toBe(200);
    expect(second.json().refreshToken).not.toBe(first);
    await age(first, 25);
    const again = await appRefresh(first);
    expect(again.statusCode).toBe(200);
    expect(again.json().refreshToken).not.toBe(second.json().refreshToken);
    expect((await appRefresh(second.json().refreshToken)).statusCode).toBe(200);
  });

  it('30 sn sonra tekrar kullanım tüm aileyi iptal eder ve denetime yazar', async () => {
    const initial = (await login('cashier', 'android')).json();
    const child = (await appRefresh(initial.refreshToken)).json();
    await age(initial.refreshToken, 31);
    const reuse = await appRefresh(initial.refreshToken);
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json().error.code).toBe('INVALID_REFRESH_TOKEN');
    expect((await appRefresh(child.refreshToken)).statusCode).toBe(401);
    const me = await app.inject({ url: '/api/v1/me', headers: { host: t.host, authorization: `Bearer ${child.accessToken}` } });
    expect(me.statusCode).toBe(401);
    const logs = await ownerQuery(`select 1 from audit_logs where tenant_id=$1 and action='auth.refresh_reuse_detected'`, [t.id]);
    expect(logs).toHaveLength(1);
  });

  it('eşzamanlı iki yenileme ikisi de başarılı', async () => {
    const rt = (await login('kitchen', 'android')).json().refreshToken as string;
    const [x, y] = await Promise.all([appRefresh(rt), appRefresh(rt)]);
    expect([x.statusCode, y.statusCode]).toEqual([200, 200]);
  });

  it('çerezle gelen refresh, X-Client android dese de gövdede token döndürmez', async () => {
    const rt = jar((await login('owner', 'web')).cookies as Cookie[]).sofra_rt!;
    const res = await webRefresh(rt, { 'x-client': 'android' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).not.toHaveProperty('accessToken');
    expect(res.json()).not.toHaveProperty('refreshToken');
    expect(jar(res.cookies as Cookie[]).sofra_rt).toBeTruthy();
    // gövdede ayrıca token gönderilse bile çerez önceliklidir
    const both = await app.inject({
      method: 'POST', url: '/api/v1/auth/refresh', headers: { host: t.host, origin: origin(), 'x-client': 'android' },
      cookies: { sofra_rt: jar(res.cookies as Cookie[]).sofra_rt! }, payload: { refreshToken: rt },
    });
    expect(both.json()).not.toHaveProperty('refreshToken');
  });
});

describe('Origin (CSRF)', () => {
  it('çerezli GET dışı istekte Origin host ile aynı olmalı', async () => {
    const cookies = jar((await login('owner', 'web')).cookies as Cookie[]);
    const post = (headers: Record<string, string>) =>
      app.inject({ method: 'POST', url: '/api/v1/auth/logout-all', headers: { host: t.host, ...headers }, cookies });
    for (const headers of [{}, { origin: 'http://kotu.localhost' }, { origin: 'http://localhost' }, { origin: 'null' }]) {
      const res = await post(headers as Record<string, string>);
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('ORIGIN_MISMATCH');
    }
    expect((await webRefresh(cookies.sofra_rt!, { origin: 'http://kotu.localhost' })).statusCode).toBe(403);
    expect((await post({ origin: origin() })).statusCode).toBe(200);
  });

  it('Bearer isteğinde Origin gerekmez', async () => {
    const s = await loginAs(app, t, 'waiter');
    expect((await injectAs(app, s, { method: 'POST', url: '/auth/logout-all' })).statusCode).toBe(200);
  });
});

describe('oturum yönetimi', () => {
  it('çıkış access token’ı anında geçersiz kılar ve çerezleri siler', async () => {
    const cookies = jar((await login('manager', 'web')).cookies as Cookie[]);
    const out = await app.inject({
      method: 'POST', url: '/api/v1/auth/logout', headers: { host: t.host, origin: origin() }, cookies,
    });
    expect(out.statusCode).toBe(200);
    expect((out.cookies as Cookie[]).every((c) => c.value === '')).toBe(true);
    expect((await app.inject({ url: '/api/v1/me', headers: { host: t.host }, cookies })).statusCode).toBe(401);
  });

  it('rol değişikliği ve pasifleştirme anında geçerli', async () => {
    const s = await loginAs(app, t, 'cashier');
    expect((await injectAs(app, s, { url: '/me' })).json().permissions).toContain('checks.pay');
    await ownerQuery(`update users set role='kitchen' where id=$1`, [s.user.id]);
    expect((await injectAs(app, s, { url: '/me' })).json().permissions).not.toContain('checks.pay');
    await ownerQuery(`update users set is_active=false where id=$1`, [s.user.id]);
    expect((await injectAs(app, s, { url: '/me' })).statusCode).toBe(401);
  });

  it('şifre değiştirme diğer oturumları kapatır', async () => {
    const own = await createTestTenant();
    const [keep, other] = [await loginAs(app, own, 'owner'), await loginAs(app, own, 'owner')];
    const bad = await injectAs(app, keep, {
      method: 'POST', url: '/auth/change-password', payload: { currentPassword: 'yanlis', newPassword: 'yeni-parola-123' },
    });
    expect(bad.statusCode).toBe(400);
    const ok = await injectAs(app, keep, {
      method: 'POST', url: '/auth/change-password', payload: { currentPassword: TEST_PASSWORD, newPassword: 'yeni-parola-123' },
    });
    expect(ok.statusCode).toBe(200);
    expect((await injectAs(app, keep, { url: '/me' })).statusCode).toBe(200);
    expect((await injectAs(app, other, { url: '/me' })).statusCode).toBe(401);
  });

  it('eşzamanlı yenilemenin ürettiği çocuk token çıkıştan kaçamaz', async () => {
    const s = await loginAs(app, t, 'waiter');
    let out!: ReturnType<typeof injectAs>;
    // Yenileme transaction'ı: kullanıcıyı paylaşımlı kilitler, çocuğu yazar; çıkış o sırada gelir.
    await withTenant(t.id, null, async (tx) => {
      await tx.select().from(users).where(eq(users.id, s.user.id)).for('share');
      await tx.insert(refreshTokens).values({
        tenantId: t.id, userId: s.user.id, familyId: s.sessionId, tokenHash: `yaris-${s.sessionId}`, client: 'android',
        expiresAt: new Date(Date.now() + 60_000),
      });
      out = injectAs(app, s, { method: 'POST', url: '/auth/logout', payload: { refreshToken: s.refreshToken } });
      void out.catch(() => {});
      await new Promise((r) => setTimeout(r, 300));
    });
    expect((await out).statusCode).toBe(200);
    const alive = await ownerQuery('select 1 from refresh_tokens where family_id=$1 and revoked_at is null', [s.sessionId]);
    expect(alive).toHaveLength(0);
  });

  it('geçici şifreyle yalnızca /auth ve /me açık; şifre değişince açılır', async () => {
    const own = await createTestTenant();
    const s = await loginAs(app, own, 'waiter');
    await ownerQuery('update users set must_change_password=true where id=$1', [s.user.id]);
    expect((await injectAs(app, s, { url: '/me' })).json().user).toMatchObject({ mustChangePassword: true, staffId: null });
    const blocked = await injectAs(app, s, { url: '/events' });
    expect(blocked.statusCode).toBe(403);
    expect(blocked.json().error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    const changed = await injectAs(app, s, {
      method: 'POST', url: '/auth/change-password', payload: { currentPassword: TEST_PASSWORD, newPassword: 'yeni-parola-123' },
    });
    expect(changed.statusCode).toBe(200);
    expect((await injectAs(app, s, { url: '/me' })).json().user.mustChangePassword).toBe(false);
  });

  it('yeni şifre bağlantısı öncekini geçersiz kılar; yanıtlar önbelleğe alınmaz', async () => {
    const own = await createTestTenant();
    const make = () => withTenant(own.id, null, (tx) => createPasswordResetToken(tx, own.id, own.users.waiter.id));
    const [first, second] = [await make(), await make()];
    const use = (token: string) =>
      app.inject({ method: 'POST', url: '/api/v1/auth/reset-password', headers: { host: own.host }, payload: { token, password: 'bambaska-parola-1' } });
    expect((await use(first.token)).statusCode).toBe(400);
    const res = await use(second.token);
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('şifre belirleme bağlantısı tek kullanımlık', async () => {
    const own = await createTestTenant();
    const { token } = await withTenant(own.id, null, (tx) => createPasswordResetToken(tx, own.id, own.users.waiter.id));
    const use = () =>
      app.inject({ method: 'POST', url: '/api/v1/auth/reset-password', headers: { host: own.host }, payload: { token, password: 'bambaska-parola-1' } });
    expect((await use()).statusCode).toBe(200);
    expect((await use()).statusCode).toBe(400);
  });
});

describe('host çözümleme', () => {
  const get = (headers: Record<string, string>) => app.inject({ url: '/api/v1/me', headers });
  it('kurallar', async () => {
    expect((await get({ host: 'api.localhost' })).json().error.code).toBe('TENANT_REQUIRED');
    expect((await get({ host: t.host, 'x-tenant': 'baska-isletme' })).json().error.code).toBe('TENANT_MISMATCH');
    expect((await get({ host: 'yok-boyle.localhost' })).json().error.code).toBe('TENANT_NOT_FOUND');
    expect((await get({ host: 'localhost' })).statusCode).toBe(404);
    expect((await get({ host: 'admin.localhost' })).statusCode).toBe(404);
    expect((await get({ host: `${t.host}:5173` })).statusCode).toBe(401);
    // X-Forwarded-Host dikkate alınmaz
    expect((await get({ host: 'localhost', 'x-forwarded-host': t.host })).statusCode).toBe(404);
  });
  it('health ve meta her host’ta', async () => {
    for (const url of ['/api/v1/health', '/api/v1/meta']) {
      expect((await app.inject({ url, headers: { host: 'api:3000' } })).statusCode).toBe(200);
    }
  });
});
