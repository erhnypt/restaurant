import { asc, eq } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { z } from 'zod';
import { anchorDayOf, checkSlug, DEFAULT_TIMEZONE, normalizePhone, type signupBody } from '@sofra/shared';
import { publicUrl, type Config } from '../../config';
import { plans, subscriptions, tenants, tenantSettings, users } from '../../db/schema';
import { withPlatform, type Tx } from '../../db/withPlatform';
import { audit } from '../../lib/audit';
import { hashPassword } from '../../lib/password';

export const toPlan = (p: typeof plans.$inferSelect) => ({
  id: p.id,
  code: p.code,
  name: p.name,
  priceMonthly: p.priceMonthly,
  maxUsers: p.maxUsers,
  maxTables: p.maxTables,
  features: p.features,
  isPublic: p.isPublic,
  sort: p.sort,
});

export const publicPlans = () =>
  withPlatform(async (tx) =>
    (await tx.select().from(plans).where(eq(plans.isPublic, true)).orderBy(asc(plans.sort), asc(plans.code))).map(toPlan),
  );

export async function slugAvailable(slug: string) {
  const problem = checkSlug(slug);
  if (problem) return { slug, available: false, reason: problem };
  const [row] = await withPlatform((tx) => tx.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, slug)));
  return row ? { slug, available: false, reason: 'taken' as const } : { slug, available: true };
}

export interface NewTenant {
  businessName: string;
  slug: string;
  ownerName: string;
  email: string;
  phone: string;
  mustChangePassword: boolean;
  trialDays: number;
  /** Deneme aboneliği mi; false ise dönem hemen biter ve ödeme beklenir (past_due). */
  isTrial: boolean;
}

/**
 * İşletme + ayarlar + abonelik + owner; herkese açık kayıt ve platform paneli ortak kullanır.
 * Çağıranın transaction'ında çalışır. Slug çakışması 409 SLUG_TAKEN olur.
 */
export async function provisionTenant(
  tx: Tx,
  input: NewTenant & { passwordHash: string; plan: typeof plans.$inferSelect },
) {
  const { plan, trialDays, isTrial } = input;
  const tenantId = uuidv7();
  const userId = uuidv7();
  const paidThrough = new Date(Date.now() + trialDays * 86_400_000);
  const phone = normalizePhone(input.phone) ?? input.phone;

  await tx.insert(tenants).values({ id: tenantId, slug: input.slug, name: input.businessName });
  await tx.insert(tenantSettings).values({ tenantId, phone, email: input.email });
  const [subscription] = await tx
    .insert(subscriptions)
    .values({
      tenantId,
      planId: plan.id,
      status: isTrial ? 'trialing' : 'past_due',
      isTrial,
      paidThrough,
      anchorDay: anchorDayOf(paidThrough, DEFAULT_TIMEZONE),
      priceMonthly: plan.priceMonthly,
    })
    .returning();
  await tx.insert(users).values({
    id: userId,
    tenantId,
    email: input.email,
    name: input.ownerName,
    role: 'owner',
    passwordHash: input.passwordHash,
    mustChangePassword: input.mustChangePassword,
  });
  return { tenantId, userId, subscription: subscription! };
}

export const loginUrlFor = (config: Config, slug: string, email: string) =>
  publicUrl(config, slug, `/giris?email=${encodeURIComponent(email)}`);

/** Herkese açık kayıt: deneme aboneliği, sahibin seçtiği şifre. */
export async function signup(config: Config, body: z.output<typeof signupBody>) {
  const passwordHash = await hashPassword(body.password);

  await withPlatform(async (tx) => {
    const all = await tx.select().from(plans).orderBy(asc(plans.sort));
    const plan = all.find((p) => p.code === 'pro') ?? all.find((p) => p.isPublic)!;
    const { tenantId, userId } = await provisionTenant(tx, {
      businessName: body.businessName,
      slug: body.slug,
      ownerName: body.name,
      email: body.email,
      phone: body.phone,
      mustChangePassword: false,
      trialDays: config.TRIAL_DAYS,
      isTrial: true,
      passwordHash,
      plan,
    });
    await audit(tx, {
      tenantId,
      actor: { type: 'user', id: userId, name: body.name },
      action: 'tenant.signed_up',
      entityType: 'tenant',
      entityId: tenantId,
      data: { plan: plan.code, acceptedTerms: true },
    });
  });

  return { slug: body.slug, email: body.email, loginUrl: loginUrlFor(config, body.slug, body.email) };
}
