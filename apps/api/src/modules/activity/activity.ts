import { and, desc, eq, inArray, isNull, lt, notInArray, or } from 'drizzle-orm';
import { can, type Permission, type Role } from '@sofra/shared';
import { auditLogs } from '../../db/schema';
import { withTenant } from '../../db/withTenant';
import { decodeCursor, paginate } from '../../lib/pagination';
import { iso } from '../../lib/serialize';
import type { AuthContext, TenantContext } from '../../types';

/** Denetim kaydının `entityType` değeri → görmek için gereken izin. Listede olmayanı yalnızca owner/manager görür. */
const VISIBLE: [Permission, string[]][] = [
  ['orders.read', ['order', 'order_item']],
  ['floor.read', ['check', 'payment', 'table', 'dining_table', 'section', 'waitlist', 'waitlist_entry']],
  ['reservations.read', ['reservation']],
  ['guests.read', ['guest']],
  ['menu.read', ['product', 'category', 'menu_category', 'menu']],
  ['inventory.read', ['ingredient', 'supplier', 'purchase_order', 'stock', 'stock_movement']],
  ['shifts.read', ['shift']],
];

export const visibleEntities = (role: Role): string[] =>
  VISIBLE.filter(([p]) => can(role, p)).flatMap(([, types]) => types);

export async function activity(tenant: TenantContext, auth: AuthContext, query: { limit: number; cursor?: string }) {
  const after = decodeCursor(query.cursor, 2);
  const at = after ? new Date(String(after[0])) : null;
  // Fatura/abonelik kayıtları yalnızca billing.read; diğer roller izinli varlık türleriyle sınırlı.
  const scope = can(auth.role, 'billing.read')
    ? undefined
    : auth.role === 'manager'
      ? or(isNull(auditLogs.entityType), notInArray(auditLogs.entityType, ['invoice', 'subscription']))
      : inArray(auditLogs.entityType, visibleEntities(auth.role));
  const rows = await withTenant(tenant.id, auth.userId, (tx) =>
    tx
      .select()
      .from(auditLogs)
      .where(
        and(
          scope,
          at ? or(lt(auditLogs.createdAt, at), and(eq(auditLogs.createdAt, at), lt(auditLogs.id, String(after![1])))) : undefined,
        ),
      )
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(query.limit + 1),
  );
  const page = paginate(rows, query.limit, (r) => [r.createdAt.toISOString(), r.id]);
  return {
    ...page,
    data: page.data.map((r) => ({
      id: r.id,
      createdAt: iso(r.createdAt),
      actorType: r.actorType,
      actorId: r.actorId,
      actorName: r.actorName,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      data: r.data,
    })),
  };
}
