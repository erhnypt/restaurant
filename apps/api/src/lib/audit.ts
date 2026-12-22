import type { Tx } from '../db/withTenant';
import { auditLogs } from '../db/schema';

export interface AuditEntry {
  /** null yalnızca platform/sistem kayıtlarında (withPlatform): plan değişikliği, admin girişi. */
  tenantId: string | null;
  actor: { type: 'user' | 'platform' | 'system'; id?: string | null; name?: string | null };
  action: string;
  entityType?: string;
  entityId?: string | null;
  /** Misafir telefonu veya alerjisi YAZMAYIN. */
  data?: Record<string, unknown>;
}

export async function audit(tx: Tx, e: AuditEntry): Promise<void> {
  await tx.insert(auditLogs).values({
    tenantId: e.tenantId,
    actorType: e.actor.type,
    actorId: e.actor.id ?? null,
    actorName: e.actor.name ?? null,
    action: e.action,
    entityType: e.entityType ?? null,
    entityId: e.entityId ?? null,
    data: e.data ?? {},
  });
}
