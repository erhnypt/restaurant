import { and, eq, isNull } from 'drizzle-orm';
import type { Tx } from '../db/withTenant';
import { passwordResetTokens } from '../db/schema';
import { randomToken, RESET_TTL_SEC, sha256 } from './tokens';

export async function invalidatePasswordResetTokens(tx: Tx, tenantId: string, userId: string): Promise<void> {
  await tx
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(
      and(eq(passwordResetTokens.tenantId, tenantId), eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)),
    );
}

/**
 * Tek kullanımlık şifre belirleme jetonu üretir, öncekileri geçersiz kılar (users ve platform reset-owner kullanır).
 * Bağlantı: publicUrl(config, slug, `/sifre-belirle?token=${token}`)
 */
export async function createPasswordResetToken(
  tx: Tx,
  tenantId: string,
  userId: string,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + RESET_TTL_SEC * 1000);
  await invalidatePasswordResetTokens(tx, tenantId, userId);
  await tx.insert(passwordResetTokens).values({ tenantId, userId, tokenHash: sha256(token), expiresAt });
  return { token, expiresAt };
}
