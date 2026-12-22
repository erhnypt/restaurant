import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { ClientKind, SessionUser } from '@sofra/shared';
import { passwordResetTokens, refreshTokens, users } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { audit } from '../../lib/audit';
import { AppError } from '../../lib/errors';
import { hashPassword, verifyPassword } from '../../lib/password';
import { invalidatePasswordResetTokens } from '../../lib/passwordReset';
import { randomToken, REFRESH_REUSE_GRACE_MS, REFRESH_TTL_SEC, sha256 } from '../../lib/tokens';

export interface IssuedSession {
  user: SessionUser;
  userId: string;
  familyId: string;
  refreshToken: string;
}

const sessionUser = (u: typeof users.$inferSelect): SessionUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  mustChangePassword: u.mustChangePassword,
  staffId: u.staffId,
});

async function insertRefresh(
  tx: Tx,
  v: { tenantId: string; userId: string; familyId: string; client: ClientKind; deviceName: string | null },
): Promise<string> {
  const token = randomToken();
  await tx.insert(refreshTokens).values({
    ...v,
    id: uuidv7(),
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + REFRESH_TTL_SEC * 1000),
  });
  return token;
}

/**
 * Oturum açma/yenileme kullanıcı satırını paylaşımlı, iptal işlemleri özel kilitler. Böylece eşzamanlı
 * yenilemenin ürettiği çocuk token iptalden kaçamaz. Sıra: önce kullanıcı, sonra token satırları.
 */
const lockUser = async (tx: Tx, userId: string, mode: 'share' | 'update') =>
  (await tx.select().from(users).where(eq(users.id, userId)).for(mode))[0];

const revokeWhere = (tx: Tx, where: ReturnType<typeof eq>) =>
  tx.update(refreshTokens).set({ revokedAt: new Date() }).where(and(where, isNull(refreshTokens.revokedAt)));

export async function login(
  tenantId: string,
  input: { email: string; password: string; deviceName?: string; client: ClientKind },
): Promise<IssuedSession> {
  const user = await withTenant(tenantId, null, async (tx) => {
    const [row] = await tx.select().from(users).where(sql`lower(${users.email}) = ${input.email.toLowerCase()}`);
    return row;
  });
  const ok = await verifyPassword(user?.passwordHash, input.password);
  if (!user || !ok || !user.isActive) throw new AppError('INVALID_CREDENTIALS');

  return withTenant(tenantId, user.id, async (tx) => {
    // Doğrulama ile bu an arasında şifre değişmiş veya hesap kapatılmış olabilir.
    const current = await lockUser(tx, user.id, 'update');
    if (!current?.isActive || current.passwordHash !== user.passwordHash) throw new AppError('INVALID_CREDENTIALS');
    const familyId = uuidv7();
    const refreshToken = await insertRefresh(tx, {
      tenantId,
      userId: user.id,
      familyId,
      client: input.client,
      deviceName: input.deviceName ?? null,
    });
    await tx.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    return { user: sessionUser(current), userId: user.id, familyId, refreshToken };
  });
}

/**
 * Döndürme: her kullanımda yeni token. Dönmüş token 30 sn içinde gelirse aynı ailede yeni çocuk;
 * sonrasında tüm aile iptal edilir ve denetim kaydı yazılır.
 */
export async function refresh(tenantId: string, token: string): Promise<IssuedSession> {
  const result = await withTenant(tenantId, null, async (tx): Promise<IssuedSession | null> => {
    const byHash = eq(refreshTokens.tokenHash, sha256(token));
    const [owner] = await tx.select({ userId: refreshTokens.userId }).from(refreshTokens).where(byHash);
    if (!owner) return null;
    const user = await lockUser(tx, owner.userId, 'share');
    const [row] = await tx.select().from(refreshTokens).where(byHash).for('update');
    if (!row || row.revokedAt || row.expiresAt.getTime() <= Date.now()) return null;

    if (!user || !user.isActive) {
      await revokeWhere(tx, eq(refreshTokens.familyId, row.familyId));
      return null;
    }
    if (row.rotatedAt && Date.now() - row.rotatedAt.getTime() > REFRESH_REUSE_GRACE_MS) {
      await revokeWhere(tx, eq(refreshTokens.familyId, row.familyId));
      await audit(tx, {
        tenantId,
        actor: { type: 'system' },
        action: 'auth.refresh_reuse_detected',
        entityType: 'user',
        entityId: user.id,
        data: { client: row.client },
      });
      return null; // iptalin commit edilmesi için burada hata fırlatılmaz
    }
    if (!row.rotatedAt) await tx.update(refreshTokens).set({ rotatedAt: new Date() }).where(eq(refreshTokens.id, row.id));
    const refreshToken = await insertRefresh(tx, {
      tenantId,
      userId: user.id,
      familyId: row.familyId,
      client: row.client,
      deviceName: row.deviceName,
    });
    return { user: sessionUser(user), userId: user.id, familyId: row.familyId, refreshToken };
  });
  if (!result) throw new AppError('INVALID_REFRESH_TOKEN');
  return result;
}

/** Çıkış: refresh token'ın (ya da oturum kimliğinin) ailesini iptal eder. */
export async function logout(tenantId: string, by: { token?: string; familyId?: string }): Promise<void> {
  await withTenant(tenantId, null, async (tx) => {
    const find = async (where: ReturnType<typeof eq>) =>
      (await tx.select({ familyId: refreshTokens.familyId, userId: refreshTokens.userId }).from(refreshTokens).where(where).limit(1))[0];
    const row =
      (by.token ? await find(eq(refreshTokens.tokenHash, sha256(by.token))) : undefined) ??
      (by.familyId ? await find(eq(refreshTokens.familyId, by.familyId)) : undefined);
    if (!row) return;
    await lockUser(tx, row.userId, 'update');
    await revokeWhere(tx, eq(refreshTokens.familyId, row.familyId));
  });
}

export async function logoutAll(tenantId: string, userId: string): Promise<void> {
  await withTenant(tenantId, userId, async (tx) => {
    await lockUser(tx, userId, 'update');
    await revokeWhere(tx, eq(refreshTokens.userId, userId));
  });
}

export async function changePassword(
  tenantId: string,
  who: { userId: string; name: string; sessionId: string },
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  const [user] = await withTenant(tenantId, who.userId, (tx) => tx.select().from(users).where(eq(users.id, who.userId)));
  if (!(await verifyPassword(user?.passwordHash, input.currentPassword))) {
    throw new AppError('VALIDATION_ERROR', { details: [{ path: 'currentPassword', message: 'Mevcut şifre hatalı.' }] });
  }
  const passwordHash = await hashPassword(input.newPassword);
  await withTenant(tenantId, who.userId, async (tx) => {
    await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, who.userId));
    await invalidatePasswordResetTokens(tx, tenantId, who.userId);
    await tx
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, who.userId), ne(refreshTokens.familyId, who.sessionId), isNull(refreshTokens.revokedAt)));
    await audit(tx, {
      tenantId,
      actor: { type: 'user', id: who.userId, name: who.name },
      action: 'auth.password_changed',
      entityType: 'user',
      entityId: who.userId,
    });
  });
}

export async function resetPassword(tenantId: string, token: string, password: string): Promise<void> {
  const passwordHash = await hashPassword(password);
  await withTenant(tenantId, null, async (tx) => {
    const byHash = eq(passwordResetTokens.tokenHash, sha256(token));
    const [owner] = await tx.select({ userId: passwordResetTokens.userId }).from(passwordResetTokens).where(byHash);
    if (owner) await lockUser(tx, owner.userId, 'update');
    const [row] = await tx.select().from(passwordResetTokens).where(byHash).for('update');
    if (!row || row.usedAt || row.expiresAt.getTime() <= Date.now()) {
      throw new AppError('VALIDATION_ERROR', { message: 'Bağlantı geçersiz veya süresi dolmuş.' });
    }
    await invalidatePasswordResetTokens(tx, tenantId, row.userId);
    await tx.update(users).set({ passwordHash, mustChangePassword: false }).where(eq(users.id, row.userId));
    await revokeWhere(tx, eq(refreshTokens.userId, row.userId));
    await audit(tx, {
      tenantId,
      actor: { type: 'user', id: row.userId },
      action: 'auth.password_reset',
      entityType: 'user',
      entityId: row.userId,
    });
  });
}
