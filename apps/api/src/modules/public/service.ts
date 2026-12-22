import { asc, eq } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { z } from 'zod';
import { anchorDayOf, checkSlug, DEFAULT_TIMEZONE, normalizePhone, type signupBody } from '@sofra/shared';
import { publicUrl, type Config } from '../../config';
import { plans, subscriptions, tenants, tenantSettings, users } from '../../db/schema';
import { withPlatform } from '../../db/withPlatform';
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

/** İşletme + ayarlar + deneme aboneliği + owner tek transaction'da. Slug çakışması 409 SLUG_TAKEN olur. */
export async function signup(config: Config, body: z.output<typeof signupBody>) {
  const passwordHash = await hashPassword(body.password);
  const tenantId = uuidv7();
  const userId = uuidv7();
  const paidThrough = new Date(Date.now() + config.TRIAL_DAYS * 86_400_000);

  await withPlatform(async (tx) => {
    const all = await tx.select().from(plans).orderBy(asc(plans.sort));
    const plan = all.find((p) => p.code === 'pro') ?? all.find((p) => p.isPublic)!;
    await tx.insert(tenants).values({ id: tenantId, slug: body.slug, name: body.businessName });
    await tx.insert(tenantSettings).values({ tenantId, phone: normalizePhone(body.phone) ?? body.phone, email: body.email });
    await tx.insert(subscriptions).values({
      tenantId,
      planId: plan.id,
      status: 'trialing',
      isTrial: true,
      paidThrough,
      anchorDay: anchorDayOf(paidThrough, DEFAULT_TIMEZONE),
      priceMonthly: plan.priceMonthly,
    });
    await tx.insert(users).values({ id: userId, tenantId, email: body.email, name: body.name, role: 'owner', passwordHash });
    await audit(tx, {
      tenantId,
      actor: { type: 'user', id: userId, name: body.name },
      action: 'tenant.signed_up',
      entityType: 'tenant',
      entityId: tenantId,
      data: { plan: plan.code, acceptedTerms: true },
    });
  });

  return {
    slug: body.slug,
    email: body.email,
    loginUrl: publicUrl(config, body.slug, `/giris?email=${encodeURIComponent(body.email)}`),
  };
}
