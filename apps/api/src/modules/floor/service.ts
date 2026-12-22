import { and, asc, count, eq, gt, inArray, lte, ne, sql } from 'drizzle-orm';
import { deriveTableStatus, type DiningTable, type FloorResponse, type Section } from '@sofra/shared';
import { checks, diningTables, orders, reservations, sections, staffMembers } from '../../db/schema';
import { iso } from '../../lib/serialize';
import type { Ctx } from '../checks/context';

export const toSection = (s: typeof sections.$inferSelect): Section => ({ id: s.id, name: s.name, sort: s.sort });

export const toTable = (t: typeof diningTables.$inferSelect): DiningTable => ({
  id: t.id,
  sectionId: t.sectionId,
  label: t.label,
  seats: t.seats,
  shape: t.shape,
  x: t.x,
  y: t.y,
  w: t.w,
  h: t.h,
  needsCleaning: t.needsCleaning,
  assignedStaffId: t.assignedStaffId,
  isActive: t.isActive,
});

export const listSections = async ({ tx }: Ctx) =>
  (await tx.select().from(sections).orderBy(asc(sections.sort), asc(sections.name), asc(sections.id))).map(toSection);

export const byLabel = sql`length(${diningTables.label}), ${diningTables.label}, ${diningTables.id}`;

export async function loadFloor(ctx: Ctx): Promise<FloorResponse> {
  const { tx } = ctx;
  const now = new Date();
  const tables = await tx
    .select({ table: diningTables, staffName: staffMembers.name })
    .from(diningTables)
    .leftJoin(staffMembers, eq(staffMembers.id, diningTables.assignedStaffId))
    .where(eq(diningTables.isActive, true))
    .orderBy(byLabel);
  const open = await tx
    .select({ check: checks, serverName: staffMembers.name })
    .from(checks)
    .leftJoin(staffMembers, eq(staffMembers.id, checks.serverStaffId))
    .where(eq(checks.status, 'open'));
  const counts = open.length
    ? await tx
        .select({ checkId: orders.checkId, status: orders.status, n: count() })
        .from(orders)
        .where(and(inArray(orders.checkId, open.map((o) => o.check.id)), ne(orders.status, 'cancelled')))
        .groupBy(orders.checkId, orders.status)
    : [];
  const upcoming = await tx
    .select()
    .from(reservations)
    .where(
      and(
        inArray(reservations.status, ['pending', 'confirmed']),
        gt(reservations.endsAt, now),
        lte(reservations.startsAt, new Date(now.getTime() + 24 * 3_600_000)),
      ),
    )
    .orderBy(asc(reservations.startsAt));

  return {
    sections: await listSections(ctx),
    tables: tables.map(({ table, staffName }) => {
      const current = open.find((o) => o.check.tableId === table.id);
      const mine = current ? counts.filter((c) => c.checkId === current.check.id) : [];
      const orderCount = mine.reduce((sum, c) => sum + c.n, 0);
      const next = upcoming.find((r) => r.tableId === table.id);
      return {
        ...toTable(table),
        assignedStaffName: staffName,
        status: deriveTableStatus({
          openCheck: current ? { billRequestedAt: current.check.billRequestedAt, orderCount } : null,
          needsCleaning: table.needsCleaning,
          nextReservationAt: next?.startsAt ?? null,
          now,
        }),
        check: current
          ? {
              id: current.check.id,
              number: current.check.number,
              partySize: current.check.partySize,
              openedAt: iso(current.check.openedAt),
              billRequestedAt: iso(current.check.billRequestedAt),
              total: current.check.total,
              paidTotal: current.check.paidTotal,
              orderCount,
              readyCount: mine.find((c) => c.status === 'ready')?.n ?? 0,
              serverName: current.serverName,
            }
          : null,
        reservation: next
          ? { id: next.id, guestName: next.guestName, startsAt: iso(next.startsAt), partySize: next.partySize }
          : null,
      };
    }),
  };
}
