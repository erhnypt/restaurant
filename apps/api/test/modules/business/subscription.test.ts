import { eq } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addBillingMonth, anchorDayOf } from '@sofra/shared';
import * as s from '../../../src/db/schema';
import { withPlatform } from '../../../src/db/withPlatform';
import { withTenant } from '../../../src/db/withTenant';
import { runJobs } from '../../../src/jobs';
import { hashPassword } from '../../../src/lib/password';
import type { App } from '../../../src/types';
import {
  createTestApp, createTestTenant, daysFromNow, injectAs, loginAs, ownerQuery, setSubscription, type SubscriptionPatch,
  type TestTenant,
} from '../../helpers';

const ADMIN = { email: 'yonetici@platform.test', password: 'platform-parola-1' };
let app: App;
let cookie: string;

const platform = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
  app.inject({
    method,
    url: `/api/v1/platform${url}`,
    payload,
    headers: { host: 'admin.localhost', origin: 'http://admin.localhost', cookie },
  });

const invoicesOf = (t: TestTenant) =>
  withPlatform((tx) => tx.select().from(s.invoices).where(eq(s.invoices.tenantId, t.id)));

beforeAll(async () => {
  app = await createTestApp();
  const passwordHash = await hashPassword(ADMIN.password);
  await createTestTenant(); // havuzları açar
  await withPlatform((tx) =>
    tx.insert(s.platformAdmins).values({ id: uuidv7(), email: ADMIN.email, passwordHash, name: 'Yönetici' }),
  );
  const res = await app.inject({
    method: 'POST',
    url: '/api/v1/platform/auth/login',
    headers: { host: 'admin.localhost' },
    payload: ADMIN,
  });
  expect(res.statusCode, res.body).toBe(200);
  cookie = `sofra_pat=${res.cookies.find((c) => c.name === 'sofra_pat')!.value}`;
});
afterAll(() => app.close());

describe('abonelik durumları', () => {
  const cases: [string, SubscriptionPatch, number, number, string | null][] = [
    ['trialing', { isTrial: true, paidThrough: daysFromNow(5) }, 200, 201, null],
    ['active', { paidThrough: daysFromNow(5) }, 200, 201, null],
    ['past_due', { paidThrough: daysFromNow(-3) }, 200, 201, null],
    ['read_only', { paidThrough: daysFromNow(-10) }, 200, 402, 'SUBSCRIPTION_READ_ONLY'],
    ['read_only', { isTrial: true, paidThrough: daysFromNow(-1) }, 200, 402, 'SUBSCRIPTION_READ_ONLY'],
    ['suspended', { paidThrough: daysFromNow(-30) }, 402, 402, 'SUBSCRIPTION_SUSPENDED'],
    ['suspended', { isTrial: true, paidThrough: daysFromNow(-15) }, 402, 402, 'SUBSCRIPTION_SUSPENDED'],
    ['suspended', { manualSuspendedAt: new Date() }, 402, 402, 'SUBSCRIPTION_SUSPENDED'],
    ['cancelled', { cancelAtPeriodEnd: true, paidThrough: daysFromNow(-1) }, 200, 402, 'SUBSCRIPTION_READ_ONLY'],
    ['cancelled', { cancelAtPeriodEnd: true, paidThrough: daysFromNow(-31) }, 402, 402, 'SUBSCRIPTION_SUSPENDED'],
  ];

  it.each(cases)('%s %o → GET %i, POST %i', async (status, patch, getCode, postCode, code) => {
    const t = await createTestTenant({ subscription: patch });
    const owner = await loginAs(app, t);
    const get = await injectAs(app, owner, { url: '/staff' });
    expect(get.statusCode, get.body).toBe(getCode);
    const post = await injectAs(app, owner, { method: 'POST', url: '/staff', payload: { name: 'A', department: 'bar' } });
    expect(post.statusCode, post.body).toBe(postCode);
    if (code) expect(post.json().error.code).toBe(code);
    const sub = await injectAs(app, owner, { url: '/subscription' });
    expect(sub.statusCode, sub.body).toBe(200);
    expect(sub.json().subscription.status).toBe(status);
    expect((await injectAs(app, owner, { url: '/exports/guests.csv' })).statusCode).toBe(200);
  });
});

describe('iş, ödeme ve platform', () => {
  it('iş iki kez çalışınca tek fatura; ödeme anında açar', async () => {
    const paidThrough = daysFromNow(-10);
    const t = await createTestTenant({ planCode: 'pro', subscription: { paidThrough } });
    const owner = await loginAs(app, t);
    const write = () => injectAs(app, owner, { method: 'POST', url: '/staff', payload: { name: 'B', department: 'bar' } });
    expect((await write()).statusCode).toBe(402); // önbelleğe de alınır

    await Promise.all([runJobs(app.config), runJobs(app.config)]);
    await runJobs(app.config);
    const [invoice, ...rest] = await invoicesOf(t);
    expect(rest).toHaveLength(0);
    expect(invoice).toMatchObject({ status: 'open', net: 199000, vat: 39800, total: 238800 });
    expect(invoice!.number).toMatch(/^SFR-\d{4}-\d{6}$/);

    const pay = (body: object) => platform('POST', `/invoices/${invoice!.id}/pay`, body);
    const ok = { amount: 238800, method: 'bank_transfer', paidAt: new Date().toISOString() };
    expect((await pay({ ...ok, amount: 100 })).statusCode).toBe(400);
    expect((await pay({ ...ok, paidAt: daysFromNow(2).toISOString() })).statusCode).toBe(400);
    const [first, second] = await Promise.all([pay(ok), pay(ok)]);
    expect([first.statusCode, second.statusCode].sort()).toEqual([200, 409]);

    expect((await write()).statusCode).toBe(201);
    const [sub] = await withPlatform((tx) => tx.select().from(s.subscriptions).where(eq(s.subscriptions.tenantId, t.id)));
    // Salt okunurdan dönüş: yeni dönem ödeme gününden.
    const start = new Date(ok.paidAt);
    expect(sub!.paidThrough).toEqual(addBillingMonth(start, anchorDayOf(start)));
    expect(sub).toMatchObject({ isTrial: false, cancelAtPeriodEnd: false, status: 'active' });
    const payments = await ownerQuery('select * from billing_payments where tenant_id = $1', [t.id]);
    expect(payments).toHaveLength(1);
  });

  it('gecikmemiş ödemede dönem eski bitişten devam eder, deneme biter', async () => {
    const paidThrough = daysFromNow(3);
    const t = await createTestTenant({ planCode: 'starter', subscription: { paidThrough, isTrial: true } });
    await runJobs(app.config);
    const [invoice] = await invoicesOf(t);
    const res = await platform('POST', `/invoices/${invoice!.id}/pay`, {
      amount: invoice!.total, method: 'cash', paidAt: new Date().toISOString(),
    });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ status: 'paid', periodStart: paidThrough.toISOString(), tenantSlug: t.slug });
  });

  it('plan değişince açık fatura yenilenir; 0 TL planda fatura açılmaz', async () => {
    const t = await createTestTenant({ planCode: 'pro', subscription: { paidThrough: daysFromNow(2) } });
    await runJobs(app.config);
    const plans = (await platform('GET', '/plans')).json().data as { id: string; code: string }[];
    const business = plans.find((p) => p.code === 'business')!;
    let res = await platform('POST', `/tenants/${t.id}/change-plan`, { planId: business.id });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toMatchObject({ priceMonthly: 399000, subscription: { planCode: 'business' } });
    expect((await invoicesOf(t)).map((i) => [i.status, i.net]).sort()).toEqual([['open', 399000], ['void', 199000]]);

    const free = await platform('POST', '/plans', {
      code: 'ucretsiz', name: 'Ücretsiz', priceMonthly: 0, maxUsers: null, maxTables: null, features: [], isPublic: false,
    });
    expect(free.statusCode, free.body).toBe(201);
    res = await platform('POST', `/tenants/${t.id}/change-plan`, { planId: free.json().id });
    expect(res.statusCode, res.body).toBe(200);
    await runJobs(app.config);
    expect((await invoicesOf(t)).filter((i) => i.status === 'open')).toHaveLength(0);
    // Süresi dolan ücretsiz abonelik ilerletilir.
    await setSubscription(t, { paidThrough: daysFromNow(-2) });
    await runJobs(app.config);
    expect((await platform('GET', `/tenants/${t.id}`)).json().subscription.status).toBe('active');
    expect((await platform('DELETE', `/plans/${free.json().id}`)).statusCode).toBe(409);
  });

  it('askı, deneme uzatma, sahip bağlantısı, liste, özet, denetim', async () => {
    const t = await createTestTenant({ subscription: { isTrial: true, paidThrough: daysFromNow(-20) } });
    const owner = await loginAs(app, t);
    expect((await injectAs(app, owner, { url: '/staff' })).statusCode).toBe(402);

    let res = await platform('POST', `/tenants/${t.id}/extend-trial`, { days: 10 });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().subscription.status).toBe('trialing');
    expect((await injectAs(app, owner, { url: '/staff' })).statusCode).toBe(200);

    res = await platform('POST', `/tenants/${t.id}/suspend`, { reason: 'İnceleme' });
    expect(res.json()).toMatchObject({ suspendReason: 'İnceleme', subscription: { status: 'suspended' } });
    expect((await injectAs(app, owner, { url: '/staff' })).statusCode).toBe(402);
    expect((await platform('GET', `/tenants?status=suspended&q=${t.slug}`)).json().data).toHaveLength(1);
    await platform('POST', `/tenants/${t.id}/unsuspend`);
    expect((await injectAs(app, owner, { url: '/staff' })).statusCode).toBe(200);

    const reset = await platform('POST', `/tenants/${t.id}/reset-owner`);
    expect(reset.statusCode, reset.body).toBe(200);
    expect(reset.json().resetUrl).toContain(`${t.slug}.localhost`);
    expect((await injectAs(app, owner, { url: '/staff' })).statusCode).toBe(401);

    const page = (await platform('GET', '/tenants?limit=2')).json();
    expect(page.data).toHaveLength(2);
    const next = (await platform('GET', `/tenants?limit=2&cursor=${page.nextCursor}`)).json();
    expect(next.data.map((x: { id: string }) => x.id)).not.toContain(page.data[0].id);

    expect((await platform('GET', '/stats')).json().total).toBeGreaterThan(2);
    const audit = (await platform('GET', `/audit?tenantId=${t.id}`)).json().data as { action: string }[];
    expect(audit.map((a) => a.action)).toEqual(
      expect.arrayContaining(['subscription.trial_extended', 'tenant.suspended', 'tenant.unsuspended', 'tenant.owner_reset_link']),
    );
    expect((await platform('GET', '/invoices?limit=1')).statusCode).toBe(200);
    expect((await platform('PATCH', `/tenants/${t.id}`, { name: 'Yeni Ad' })).json().tenant.name).toBe('Yeni Ad');
  });

  it('platform oturumu olmadan 401, kiracı host’unda 404', async () => {
    const anon = await app.inject({ url: '/api/v1/platform/stats', headers: { host: 'admin.localhost' } });
    expect(anon.statusCode).toBe(401);
    const wrong = await app.inject({ url: '/api/v1/platform/stats', headers: { host: 'x.localhost', cookie } });
    expect(wrong.statusCode).toBe(404);
  });

  it('süresi dolan oturum ve 48 saati geçen idempotency anahtarı silinir', async () => {
    const t = await createTestTenant();
    const tenantId = t.id;
    const userId = t.users.owner.id;
    await withTenant(tenantId, userId, (tx) =>
      tx.insert(s.idempotencyKeys).values([
        { tenantId, userId, key: uuidv7(), method: 'POST', path: '/a', requestHash: 'x', createdAt: daysFromNow(-3) },
        { tenantId, userId, key: uuidv7(), method: 'POST', path: '/b', requestHash: 'x' },
      ]),
    );
    await runJobs(app.config);
    const rows = await ownerQuery<{ path: string }>('select path from idempotency_keys where tenant_id = $1', [tenantId]);
    expect(rows.map((r) => r.path)).toEqual(['/b']);
  });

  it('platform rolü misafir tablosunu okuyamaz', async () => {
    await expect(withPlatform((tx) => tx.select().from(s.guests))).rejects.toMatchObject({
      cause: { message: expect.stringContaining('permission denied') },
    });
  });
});
