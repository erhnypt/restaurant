import { sql } from 'drizzle-orm';
import { PG_EVENT_CHANNEL, type SseTopic } from '@sofra/shared';
import type { Tx } from '../db/withTenant';

/** Transaction içinde çağırın; olay yalnızca commit'te teslim edilir. */
export async function notify(tx: Tx, tenantId: string, topic: SseTopic, id: string | null = null): Promise<void> {
  await tx.execute(sql`select pg_notify(${PG_EVENT_CHANNEL}, ${JSON.stringify({ tenantId, topic, id })})`);
}
