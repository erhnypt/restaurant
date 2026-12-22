import { sql } from 'drizzle-orm';
import type { Tx } from '../db/withTenant';
import { counters } from '../db/schema';

/** Atomik sıra numarası. Satın alma siparişleri için businessDate olarak '1970-01-01' kullanın. */
export async function nextCounter(
  tx: Tx,
  tenantId: string,
  kind: 'check' | 'order' | 'purchase_order',
  businessDate: string,
): Promise<number> {
  const [row] = await tx
    .insert(counters)
    .values({ tenantId, kind, businessDate, value: 1 })
    .onConflictDoUpdate({
      target: [counters.tenantId, counters.kind, counters.businessDate],
      set: { value: sql`${counters.value} + 1` },
    })
    .returning({ value: counters.value });
  return row!.value;
}
