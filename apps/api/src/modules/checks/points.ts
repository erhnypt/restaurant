/** Puan bakiyesi: iptal edilmemiş adisyonlarda kazanılan eksi kullanılan. */
import { and, inArray, ne, sql } from 'drizzle-orm';
import { checks } from '../../db/schema';
import type { Tx } from '../../db/withTenant';

export async function pointBalances(tx: Tx, guestIds: string[]): Promise<Map<string, number>> {
  if (!guestIds.length) return new Map();
  const rows = await tx
    .select({ guestId: checks.guestId, points: sql<string>`sum(${checks.pointsEarned} - ${checks.pointsRedeemed})` })
    .from(checks)
    .where(and(inArray(checks.guestId, guestIds), ne(checks.status, 'void')))
    .groupBy(checks.guestId);
  return new Map(rows.map((r) => [r.guestId!, Number(r.points)]));
}
