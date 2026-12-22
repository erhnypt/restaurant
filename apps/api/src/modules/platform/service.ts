/** Platform: admin girişi, planlar, denetim. */
import { and, asc, desc, eq, lt, or, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { z } from 'zod';
import type { planCreateBody, planUpdateBody, platformAuditQuery } from '@sofra/shared';
import { auditLogs, plans, platformAdmins, tenants } from '../../db/schema';
import { withPlatform, type Tx } from '../../db/withPlatform';
import { audit } from '../../lib/audit';
import { AppError, found } from '../../lib/errors';
import { decodeCursor, paginate } from '../../lib/pagination';
import { verifyPassword } from '../../lib/password';
import { iso } from '../../lib/serialize';
import { invalidateTenantCache } from '../../plugins/tenant';
import type { PlatformAdminContext } from '../../types';
import { toPlan } from '../public/service';

export const platformAudit = (
  tx: Tx,
  admin: PlatformAdminContext,
  tenantId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  data: Record<string, unknown> = {},
) =>
  audit(tx, {
    tenantId,
    actor: { type: 'platform', id: admin.id, name: admin.name },
    action,
    entityType,
    entityId,
    data,
  });

export async function login(email: string, password: string): Promise<PlatformAdminContext> {
  const [row] = await withPlatform((tx) =>
    tx.select().from(platformAdmins).where(sql`lower(${platformAdmins.email}) = ${email}`),
  );
  const ok = await verifyPassword(row?.passwordHash, password);
  if (!row || !ok || !row.isActive) throw new AppError('INVALID_CREDENTIALS');
  const who = { id: row.id, email: row.email, name: row.name };
  await withPlatform((tx) => platformAudit(tx, who, null, 'platform.login', 'platform_admin', row.id));
  return who;
}

export const listPlans = () =>
  withPlatform(async (tx) => (await tx.select().from(plans).orderBy(asc(plans.sort), asc(plans.code))).map(toPlan));

export const createPlan = (admin: PlatformAdminContext, body: z.output<typeof planCreateBody>) =>
  withPlatform(async (tx) => {
    const [row] = await tx.insert(plans).values({ ...body, id: uuidv7() }).returning();
    await platformAudit(tx, admin, null, 'plan.created', 'plan', row!.id, { code: row!.code });
    return toPlan(row!);
  });

/** Fiyat değişikliği mevcut aboneliklere yansımaz (price_monthly anlık kopyadır); sınır ve özellikler yansır. */
export async function updatePlan(admin: PlatformAdminContext, id: string, body: z.output<typeof planUpdateBody>) {
  const plan = await withPlatform(async (tx) => {
    const [current] = await tx.select().from(plans).where(eq(plans.id, id)).for('update');
    found(current);
    if (!Object.keys(body).length) return toPlan(current!);
    const [row] = await tx.update(plans).set(body).where(eq(plans.id, id)).returning();
    await platformAudit(tx, admin, null, 'plan.updated', 'plan', id, { code: row!.code, fields: Object.keys(body) });
    return toPlan(row!);
  });
  invalidateTenantCache();
  return plan;
}

export const deletePlan = (admin: PlatformAdminContext, id: string) =>
  withPlatform(async (tx) => {
    const [row] = await tx.delete(plans).where(eq(plans.id, id)).returning({ code: plans.code });
    await platformAudit(tx, admin, null, 'plan.deleted', 'plan', id, { code: found(row).code });
  });

export async function listAudit(query: z.output<typeof platformAuditQuery>) {
  const after = decodeCursor(query.cursor, 2);
  const at = after ? new Date(String(after[0])) : null;
  const rows = await withPlatform((tx) =>
    tx
      .select({ log: auditLogs, tenantName: tenants.name })
      .from(auditLogs)
      .leftJoin(tenants, eq(tenants.id, auditLogs.tenantId))
      .where(
        and(
          query.tenantId ? eq(auditLogs.tenantId, query.tenantId) : undefined,
          at ? or(lt(auditLogs.createdAt, at), and(eq(auditLogs.createdAt, at), lt(auditLogs.id, String(after![1])))) : undefined,
        ),
      )
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(query.limit + 1),
  );
  const page = paginate(rows, query.limit, (r) => [r.log.createdAt.toISOString(), r.log.id]);
  return {
    ...page,
    data: page.data.map(({ log, tenantName }) => ({
      id: log.id,
      createdAt: iso(log.createdAt),
      actorType: log.actorType,
      actorId: log.actorId,
      actorName: log.actorName,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      data: log.data,
      tenantId: log.tenantId,
      tenantName,
    })),
  };
}
