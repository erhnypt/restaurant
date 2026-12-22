/**
 * Test yardımcıları (P2/P3 de bunları kullanır).
 *
 *   const app = await createTestApp();
 *   const t = await createTestTenant({ planCode: 'pro' });
 *   const waiter = await loginAs(app, t, 'waiter');
 *   const res = await injectAs(app, waiter, { method: 'POST', url: '/checks', payload: {...} });
 *
 * `url` '/api/' ile başlamıyorsa '/api/v1' eklenir; POST'lara rastgele Idempotency-Key konur
 * (`idempotencyKey: false` kapatır, string verirseniz o kullanılır).
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { InjectOptions, LightMyRequestResponse } from 'fastify';
import { v7 as uuidv7 } from 'uuid';
import { ROLES, type Role } from '@sofra/shared';
import { buildApp, type BuildOptions } from '../../src/app';
import { plans, refreshTokens, subscriptions, tenants, tenantSettings, users } from '../../src/db/schema';
import { withPlatform } from '../../src/db/withPlatform';
import { withTenant } from '../../src/db/withTenant';
import { hashPassword } from '../../src/lib/password';
import { randomToken, sha256, signAccessToken } from '../../src/lib/tokens';
import { invalidateTenantCache } from '../../src/plugins/tenant';
import type { App } from '../../src/types';
import { ensurePools, testConfig } from './db';

export { ownerPool, ownerQuery, testConfig, ensurePools } from './db';

export const TEST_PASSWORD = 'test-parola-123';
let passwordHash: Promise<string> | null = null;

export async function createTestApp(opts: Partial<BuildOptions> = {}): Promise<App> {
  const app = await buildApp({ config: testConfig(), logger: false, ...opts });
  await app.ready();
  return app;
}

export interface TestUser {
  id: string;
  email: string;
  name: string;
  role: Role;
}

export interface TestTenant {
  id: string;
  slug: string;
  host: string;
  users: Record<Role, TestUser>;
}

export interface SubscriptionPatch {
  paidThrough?: Date;
  isTrial?: boolean;
  cancelAtPeriodEnd?: boolean;
  manualSuspendedAt?: Date | null;
}

const DAY = 86_400_000;
export const daysFromNow = (n: number): Date => new Date(Date.now() + n * DAY);

/** Aktif abonelikli (varsayılan plan: business) yeni kiracı + her rolden bir kullanıcı. */
export async function createTestTenant(
  opts: { planCode?: 'starter' | 'pro' | 'business'; slug?: string; subscription?: SubscriptionPatch } = {},
): Promise<TestTenant> {
  ensurePools();
  const slug = opts.slug ?? `t-${randomBytes(6).toString('hex')}`;
  const id = uuidv7();
  const password = await (passwordHash ??= hashPassword(TEST_PASSWORD));
  const people = Object.fromEntries(
    ROLES.map((role) => [role, { id: uuidv7(), email: `${role}@${slug}.test`, name: `Test ${role}`, role }]),
  ) as Record<Role, TestUser>;

  await withPlatform(async (tx) => {
    const [plan] = await tx.select().from(plans).where(eq(plans.code, opts.planCode ?? 'business'));
    await tx.insert(tenants).values({ id, slug, name: `İşletme ${slug}` });
    await tx.insert(tenantSettings).values({ tenantId: id });
    await tx.insert(subscriptions).values({
      tenantId: id,
      planId: plan!.id,
      status: 'active',
      isTrial: false,
      paidThrough: daysFromNow(20),
      anchorDay: 1,
      priceMonthly: plan!.priceMonthly,
      ...opts.subscription,
    });
    await tx.insert(users).values(Object.values(people).map((u) => ({ ...u, tenantId: id, passwordHash: password })));
  });
  return { id, slug, host: `${slug}.localhost`, users: people };
}

export async function setSubscription(t: TestTenant, patch: SubscriptionPatch): Promise<void> {
  await withPlatform((tx) => tx.update(subscriptions).set(patch).where(eq(subscriptions.tenantId, t.id)));
  invalidateTenantCache(t.id);
}

export interface Session {
  tenant: TestTenant;
  user: TestUser;
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

/** Giriş ucunu (ve hız sınırını) kullanmadan oturum açar. */
export async function loginAs(app: App, tenant: TestTenant, role: Role = 'owner'): Promise<Session> {
  const user = tenant.users[role];
  const sessionId = uuidv7();
  const refreshToken = randomToken();
  await withTenant(tenant.id, user.id, (tx) =>
    tx.insert(refreshTokens).values({
      tenantId: tenant.id,
      userId: user.id,
      familyId: sessionId,
      tokenHash: sha256(refreshToken),
      client: 'android',
      expiresAt: daysFromNow(30),
    }),
  );
  const accessToken = await signAccessToken(app.config.JWT_SECRET, { userId: user.id, tenantId: tenant.id, sessionId });
  return { tenant, user, accessToken, refreshToken, sessionId };
}

export type InjectAsOptions = Omit<InjectOptions, 'url'> & { url: string; idempotencyKey?: string | false };

export function injectAs(app: App, session: Session, options: InjectAsOptions): Promise<LightMyRequestResponse> {
  const { idempotencyKey, url, headers, ...rest } = options;
  const method = String(rest.method ?? 'GET').toUpperCase();
  const key = idempotencyKey === undefined && method === 'POST' ? randomUUID() : idempotencyKey;
  return app.inject({
    ...rest,
    url: url.startsWith('/api/') ? url : `/api/v1${url}`,
    headers: {
      host: session.tenant.host,
      authorization: `Bearer ${session.accessToken}`,
      'x-client': 'android',
      ...(key ? { 'idempotency-key': key } : {}),
      ...headers,
    },
  });
}
