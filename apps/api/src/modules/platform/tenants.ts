/** Platform: işletme listesi, detay ve abonelik işlemleri. */
import { randomBytes } from 'node:crypto';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { z } from 'zod';
import {
  anchorDayOf, computeSubscription, type platformTenantCreateBody, type platformTenantListQuery, type platformTenantUpdateBody,
  type SubscriptionStatus,
} from '@sofra/shared';
import { publicUrl, type Config } from '../../config';
import { billingPayments, invoices, plans, refreshTokens, subscriptions, tenants, tenantSettings, users } from '../../db/schema';
import { withPlatform, type Tx } from '../../db/withPlatform';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { decodeKeyset, encodeCursor } from '../../lib/pagination';
import { hashPassword } from '../../lib/password';
import { createPasswordResetToken } from '../../lib/passwordReset';
import { iso } from '../../lib/serialize';
import { subscriptionSummary } from '../../lib/subscriptionSummary';
import { invalidateTenantCache, resolveTenant } from '../../plugins/tenant';
import { ensureBilling, voidOpenInvoice, type SubscriptionRow } from '../../jobs/billing';
import type { PlatformAdminContext } from '../../types';
import { loginUrlFor, provisionTenant } from '../public/service';
import { toInvoice, toPayment } from '../subscription/serialize';
import { platformAudit } from './service';

const selectTenants = (tx: Tx) =>
  tx
    .select({ tenant: tenants, sub: subscriptions, planCode: plans.code, planName: plans.name })
    .from(tenants)
    .innerJoin(subscriptions, eq(subscriptions.tenantId, tenants.id))
    .innerJoin(plans, eq(plans.id, subscriptions.planId));

type TenantRow = Awaited<ReturnType<typeof selectTenants>>[number];

const toTenant = (r: TenantRow, now: Date) => ({
  id: r.tenant.id,
  slug: r.tenant.slug,
  name: r.tenant.name,
  createdAt: iso(r.tenant.createdAt),
  status: computeSubscription(r.sub, now).status,
  planCode: r.planCode,
  planName: r.planName,
  paidThrough: iso(r.sub.paidThrough),
  isTrial: r.sub.isTrial,
});

// Durum anlık hesaplandığı için süzme ve sayfalama bellekte yapılır (tek sunuculuk ölçek).
export async function list(query: z.output<typeof platformTenantListQuery>) {
  const like = query.q ? `%${query.q.replace(/[\\%_]/g, '\\$&')}%` : null;
  const rows = await withPlatform((tx) =>
    selectTenants(tx)
      .where(and(isNull(tenants.deletedAt), like ? or(ilike(tenants.name, like), ilike(tenants.slug, like)) : undefined))
      .orderBy(desc(tenants.createdAt), desc(tenants.id)),
  );
  const now = new Date();
  let data = rows.map((r) => toTenant(r, now));
  if (query.status) data = data.filter((t) => t.status === query.status);
  const after = decodeKeyset(query.cursor);
  if (after) {
    const { id } = after;
    const at = after.at.toISOString();
    data = data.filter((t) => t.createdAt < at || (t.createdAt === at && t.id < id));
  }
  if (data.length <= query.limit) return { data };
  const page = data.slice(0, query.limit);
  const last = page[page.length - 1]!;
  return { data: page, nextCursor: encodeCursor([last.createdAt, last.id]) };
}

export async function stats() {
  const { rows, openTotal } = await withPlatform(async (tx) => ({
    rows: await selectTenants(tx).where(isNull(tenants.deletedAt)),
    openTotal: (
      await tx.select({ n: sql<string>`coalesce(sum(${invoices.total}), 0)` }).from(invoices).where(eq(invoices.status, 'open'))
    )[0]!.n,
  }));
  const now = new Date();
  const count: Record<SubscriptionStatus, number> = {
    trialing: 0, active: 0, past_due: 0, read_only: 0, suspended: 0, cancelled: 0,
  };
  let mrr = 0;
  for (const r of rows) {
    const { status } = computeSubscription(r.sub, now);
    count[status]++;
    if (status === 'active' || status === 'past_due') mrr += r.sub.priceMonthly;
  }
  return {
    total: rows.length,
    trialing: count.trialing,
    active: count.active,
    pastDue: count.past_due,
    readOnly: count.read_only,
    suspended: count.suspended,
    cancelled: count.cancelled,
    mrr,
    openInvoiceTotal: Number(openTotal),
  };
}

export async function detail(id: string) {
  const data = await withPlatform(async (tx) => {
    const [row] = await selectTenants(tx).where(and(eq(tenants.id, id), isNull(tenants.deletedAt)));
    found(row);
    const [settings] = await tx.select({ phone: tenantSettings.phone }).from(tenantSettings).where(eq(tenantSettings.tenantId, id));
    const [owner] = await tx
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(and(eq(users.tenantId, id), eq(users.role, 'owner'), eq(users.isActive, true)))
      .orderBy(asc(users.createdAt), asc(users.id))
      .limit(1);
    const [count] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(users)
      .where(and(eq(users.tenantId, id), eq(users.isActive, true)));
    const invoiceRows = await tx.select().from(invoices).where(eq(invoices.tenantId, id)).orderBy(desc(invoices.createdAt)).limit(24);
    const paymentRows = await tx
      .select()
      .from(billingPayments)
      .where(eq(billingPayments.tenantId, id))
      .orderBy(desc(billingPayments.paidAt))
      .limit(24);
    return { row: row!, phone: settings?.phone ?? null, owner: owner ?? null, userCount: count!.n, invoiceRows, paymentRows };
  });
  const context = found(await resolveTenant(data.row.tenant.slug));
  return {
    tenant: toTenant(data.row, new Date()),
    subscription: subscriptionSummary(context),
    priceMonthly: data.row.sub.priceMonthly,
    suspendReason: data.row.sub.suspendReason,
    phone: data.phone,
    owner: data.owner,
    userCount: data.userCount,
    invoices: data.invoiceRows.map(toInvoice),
    payments: data.paymentRows.map(toPayment),
  };
}

/**
 * Panelden işletme açma. Geçici şifre yalnızca yanıtta döner; loglanmaz, denetim kaydına yazılmaz.
 * Idempotency-Key kullanılmaz (saklanan yanıt şifreyi içerirdi): yineleme 409 SLUG_TAKEN alır,
 * yanıtı kaybolan istek için işletme detayındaki "Sahip şifre bağlantısı" kullanılır.
 */
export async function create(config: Config, admin: PlatformAdminContext, body: z.output<typeof platformTenantCreateBody>) {
  const temporaryPassword = randomBytes(12).toString('base64url');
  const passwordHash = await hashPassword(temporaryPassword);

  const id = await withPlatform(async (tx) => {
    const [plan] = await tx.select().from(plans).where(eq(plans.id, body.planId));
    if (!plan) throw new AppError('INVALID_REFERENCE');
    const { tenantId, subscription } = await provisionTenant(tx, {
      businessName: body.businessName,
      slug: body.slug,
      ownerName: body.name,
      email: body.email,
      phone: body.phone,
      mustChangePassword: true,
      trialDays: body.trialDays,
      isTrial: body.trialDays > 0,
      passwordHash,
      plan,
    });
    // Denemesizde ilk fatura saatlik işi beklemeden açılır.
    if (body.trialDays === 0) await rebill(tx, config, subscription, false);
    await platformAudit(tx, admin, tenantId, 'tenant.created', 'tenant', tenantId, {
      plan: plan.code,
      trialDays: body.trialDays,
    });
    return tenantId;
  });

  return { id, slug: body.slug, email: body.email, loginUrl: loginUrlFor(config, body.slug, body.email), temporaryPassword };
}

/** Abonelik satırını kilitler, değişikliği uygular, önbelleği temizler ve güncel detayı döndürür. */
async function change(tenantId: string, fn: (tx: Tx, sub: SubscriptionRow) => Promise<void>) {
  await withPlatform(async (tx) => {
    const [sub] = await tx.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId)).for('update');
    await fn(tx, found(sub));
    const [after] = await tx.select().from(subscriptions).where(eq(subscriptions.tenantId, tenantId));
    const { status } = computeSubscription(after!, new Date());
    if (status !== after!.status) await tx.update(subscriptions).set({ status }).where(eq(subscriptions.id, after!.id));
    await notify(tx, tenantId, 'subscription');
  });
  invalidateTenantCache(tenantId);
  return detail(tenantId);
}

const reload = async (tx: Tx, sub: SubscriptionRow) =>
  (await tx.select().from(subscriptions).where(eq(subscriptions.id, sub.id)))[0]!;

async function rebill(tx: Tx, config: Config, sub: SubscriptionRow, force: boolean) {
  const current = await reload(tx, sub);
  const [plan] = await tx.select({ name: plans.name }).from(plans).where(eq(plans.id, current.planId));
  await ensureBilling(tx, current, { planName: plan!.name, vatBp: config.SAAS_VAT_BP, now: new Date(), force });
}

export const update = (
  config: Config,
  admin: PlatformAdminContext,
  id: string,
  body: z.output<typeof platformTenantUpdateBody>,
) =>
  change(id, async (tx, sub) => {
    if (body.name !== undefined) await tx.update(tenants).set({ name: body.name }).where(eq(tenants.id, id));
    if (body.cancelAtPeriodEnd !== undefined && body.cancelAtPeriodEnd !== sub.cancelAtPeriodEnd) {
      await tx.update(subscriptions).set({ cancelAtPeriodEnd: body.cancelAtPeriodEnd }).where(eq(subscriptions.id, sub.id));
      if (body.cancelAtPeriodEnd) await voidOpenInvoice(tx, sub);
      else await rebill(tx, config, sub, false);
    }
    await platformAudit(tx, admin, id, 'tenant.updated', 'tenant', id, body);
  });

export const suspend = (admin: PlatformAdminContext, id: string, reason: string) =>
  change(id, async (tx, sub) => {
    await tx
      .update(subscriptions)
      .set({ manualSuspendedAt: sub.manualSuspendedAt ?? new Date(), suspendReason: reason })
      .where(eq(subscriptions.id, sub.id));
    await platformAudit(tx, admin, id, 'tenant.suspended', 'tenant', id, { reason });
  });

export const unsuspend = (admin: PlatformAdminContext, id: string) =>
  change(id, async (tx, sub) => {
    if (!sub.manualSuspendedAt) throw new AppError('CONFLICT', { message: 'İşletme elle askıya alınmamış.' });
    await tx.update(subscriptions).set({ manualSuspendedAt: null, suspendReason: null }).where(eq(subscriptions.id, sub.id));
    await platformAudit(tx, admin, id, 'tenant.unsuspended', 'tenant', id);
  });

export const extendTrial = (config: Config, admin: PlatformAdminContext, id: string, days: number) =>
  change(id, async (tx, sub) => {
    if (!sub.isTrial) throw new AppError('CONFLICT', { message: 'Abonelik deneme döneminde değil.' });
    const paidThrough = new Date(Math.max(Date.now(), sub.paidThrough.getTime()) + days * 86_400_000);
    await tx.update(subscriptions).set({ paidThrough, anchorDay: anchorDayOf(paidThrough) }).where(eq(subscriptions.id, sub.id));
    await voidOpenInvoice(tx, sub);
    await rebill(tx, config, sub, false);
    await platformAudit(tx, admin, id, 'subscription.trial_extended', 'subscription', sub.id, { days });
  });

export const changePlan = (config: Config, admin: PlatformAdminContext, id: string, planId: string) =>
  change(id, async (tx, sub) => {
    const [plan] = await tx.select().from(plans).where(eq(plans.id, planId));
    if (!plan) throw new AppError('INVALID_REFERENCE');
    if (plan.id === sub.planId && plan.priceMonthly === sub.priceMonthly) return;
    await tx.update(subscriptions).set({ planId, priceMonthly: plan.priceMonthly }).where(eq(subscriptions.id, sub.id));
    const voided = await voidOpenInvoice(tx, sub);
    await rebill(tx, config, sub, voided !== null);
    await platformAudit(tx, admin, id, 'subscription.plan_changed', 'subscription', sub.id, { plan: plan.code, voided });
  });

export async function resetOwner(config: Config, admin: PlatformAdminContext, tenantId: string) {
  return withPlatform(async (tx) => {
    const [tenant] = await tx.select().from(tenants).where(and(eq(tenants.id, tenantId), isNull(tenants.deletedAt)));
    found(tenant);
    // Kilit sırası: önce users, sonra refresh_tokens.
    const [owner] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.tenantId, tenantId), eq(users.role, 'owner'), eq(users.isActive, true)))
      .orderBy(asc(users.createdAt), asc(users.id))
      .limit(1)
      .for('update');
    const { id: userId } = found(owner);
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.tenantId, tenantId), eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
    const { token, expiresAt } = await createPasswordResetToken(tx, tenantId, userId);
    await platformAudit(tx, admin, tenantId, 'tenant.owner_reset_link', 'user', userId);
    return { resetUrl: publicUrl(config, tenant!.slug, `/sifre-belirle?token=${token}`), expiresAt: expiresAt.toISOString() };
  });
}
