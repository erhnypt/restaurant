import { randomBytes } from 'node:crypto';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { z } from 'zod';
import { canManageUser, type Role, type userCreateBody, type userUpdateBody } from '@sofra/shared';
import { orders, payments, refreshTokens, stockMovements, tenantSettings, users } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { audit } from '../../lib/audit';
import { AppError, found } from '../../lib/errors';
import { hashPassword } from '../../lib/password';
import { createPasswordResetToken, invalidatePasswordResetTokens } from '../../lib/passwordReset';
import { iso } from '../../lib/serialize';
import { assertWithinPlanLimit } from '../../plugins/subscriptionGate';
import type { AuthContext, TenantContext } from '../../types';

const toUser = (u: typeof users.$inferSelect) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  isActive: u.isActive,
  mustChangePassword: u.mustChangePassword,
  staffId: u.staffId,
  lastLoginAt: iso(u.lastLoginAt),
  createdAt: iso(u.createdAt),
});

/** Plan sınırı ve son owner yarışları: önce tenant_settings kilidi. */
const lockTenant = (tx: Tx, tenantId: string) =>
  tx.select({ id: tenantSettings.tenantId }).from(tenantSettings).where(eq(tenantSettings.tenantId, tenantId)).for('update');

const countUsers = async (tx: Tx, where: ReturnType<typeof and>) =>
  (await tx.select({ n: sql<number>`count(*)::int` }).from(users).where(where))[0]!.n;

/** Kilit sırası: önce users, sonra refresh_tokens. */
async function lockTarget(tx: Tx, auth: AuthContext, id: string) {
  const [row] = await tx.select().from(users).where(eq(users.id, id)).for('update');
  const target = found(row);
  if (!canManageUser(auth.role, target.role)) throw new AppError('FORBIDDEN');
  return target;
}

async function assertNotLastOwner(tx: Tx, target: { role: Role; isActive: boolean }): Promise<void> {
  if (target.role !== 'owner' || !target.isActive) return;
  if ((await countUsers(tx, and(eq(users.role, 'owner'), eq(users.isActive, true)))) <= 1) throw new AppError('LAST_OWNER');
}

const revokeSessions = (tx: Tx, userId: string, keepFamily?: string) =>
  tx
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(refreshTokens.userId, userId),
        isNull(refreshTokens.revokedAt),
        keepFamily ? ne(refreshTokens.familyId, keepFamily) : undefined,
      ),
    );

const log = (tx: Tx, tenantId: string, auth: AuthContext, action: string, id: string, data: Record<string, unknown>) =>
  audit(tx, {
    tenantId,
    actor: { type: 'user', id: auth.userId, name: auth.name },
    action,
    entityType: 'user',
    entityId: id,
    data,
  });

export const listUsers = (tenant: TenantContext, auth: AuthContext) =>
  withTenant(tenant.id, auth.userId, async (tx) =>
    (await tx.select().from(users).orderBy(asc(users.name), asc(users.id))).map(toUser),
  );

export async function createUser(tenant: TenantContext, auth: AuthContext, body: z.output<typeof userCreateBody>) {
  if (!canManageUser(auth.role, body.role)) throw new AppError('FORBIDDEN');
  const temporaryPassword = body.password ? undefined : randomBytes(9).toString('base64url');
  const passwordHash = await hashPassword(body.password ?? temporaryPassword!);
  return withTenant(tenant.id, auth.userId, async (tx) => {
    await lockTenant(tx, tenant.id);
    assertWithinPlanLimit(tenant, 'users', await countUsers(tx, eq(users.isActive, true)));
    const [row] = await tx
      .insert(users)
      .values({
        id: uuidv7(),
        tenantId: tenant.id,
        email: body.email,
        name: body.name,
        role: body.role,
        staffId: body.staffId ?? null,
        passwordHash,
        mustChangePassword: !!temporaryPassword,
      })
      .returning();
    await log(tx, tenant.id, auth, 'user.created', row!.id, { name: row!.name, role: row!.role });
    return { user: toUser(row!), temporaryPassword };
  });
}

export const updateUser = (tenant: TenantContext, auth: AuthContext, id: string, body: z.output<typeof userUpdateBody>) =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    await lockTenant(tx, tenant.id);
    const target = await lockTarget(tx, auth, id);
    if (!Object.keys(body).length) return toUser(target);
    if (body.role && !canManageUser(auth.role, body.role)) throw new AppError('FORBIDDEN');
    const deactivating = body.isActive === false && target.isActive;
    if (deactivating && id === auth.userId) {
      throw new AppError('CONFLICT', { message: 'Kendi hesabınızı pasifleştiremezsiniz.' });
    }
    if (deactivating || (body.role && body.role !== 'owner')) await assertNotLastOwner(tx, target);
    if (body.isActive === true && !target.isActive) {
      assertWithinPlanLimit(tenant, 'users', await countUsers(tx, eq(users.isActive, true)));
    }
    const [row] = await tx.update(users).set(body).where(eq(users.id, id)).returning();
    if (deactivating) await revokeSessions(tx, id);
    if (deactivating || (body.email && body.email !== target.email.toLowerCase())) {
      await invalidatePasswordResetTokens(tx, tenant.id, id);
    }
    await log(tx, tenant.id, auth, 'user.updated', id, { name: row!.name, role: row!.role, fields: Object.keys(body) });
    return toUser(row!);
  });

/** Geçmişi olan (giriş yapmış, işlem kaydetmiş) kullanıcı pasifleştirilir, yoksa silinir. */
export const deleteUser = (tenant: TenantContext, auth: AuthContext, id: string) =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    await lockTenant(tx, tenant.id);
    const target = await lockTarget(tx, auth, id);
    if (id === auth.userId) throw new AppError('CONFLICT', { message: 'Kendi hesabınızı silemezsiniz.' });
    await assertNotLastOwner(tx, target);
    const history =
      !!target.lastLoginAt ||
      (await tx.select({ id: orders.id }).from(orders).where(eq(orders.createdBy, id)).limit(1)).length > 0 ||
      (await tx.select({ id: payments.id }).from(payments).where(eq(payments.receivedBy, id)).limit(1)).length > 0 ||
      (await tx.select({ id: stockMovements.id }).from(stockMovements).where(eq(stockMovements.userId, id)).limit(1)).length > 0;
    if (history) {
      await tx.update(users).set({ isActive: false }).where(eq(users.id, id));
      await revokeSessions(tx, id);
      await invalidatePasswordResetTokens(tx, tenant.id, id);
    } else await tx.delete(users).where(eq(users.id, id));
    await log(tx, tenant.id, auth, history ? 'user.deactivated' : 'user.deleted', id, { name: target.name });
  });

export const resetPassword = (tenant: TenantContext, auth: AuthContext, id: string) =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    const target = await lockTarget(tx, auth, id);
    if (!target.isActive) throw new AppError('CONFLICT', { message: 'Pasif kullanıcı için bağlantı üretilemez.' });
    await revokeSessions(tx, id, id === auth.userId ? auth.sessionId : undefined);
    const link = await createPasswordResetToken(tx, tenant.id, id);
    await log(tx, tenant.id, auth, 'user.password_reset_link', id, { name: target.name });
    return link;
  });
