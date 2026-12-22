import { and, asc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { addDays, businessDate, businessDayRange, can, DEFAULT_DAY_START_HOUR, type Overview } from '@sofra/shared';
import { diningTables, ingredients, reservations, tenantSettings } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import { iso } from '../../lib/serialize';
import type { AuthContext, TenantContext } from '../../types';

async function dayTotals(tx: Tx, day: string) {
  const { rows } = await tx.execute<{ total: string; dine_total: string; dine_covers: number }>(sql`
    select coalesce(sum(total), 0)::bigint as total,
           coalesce(sum(total) filter (where channel = 'dine_in'), 0)::bigint as dine_total,
           coalesce(sum(party_size) filter (where channel = 'dine_in'), 0)::int as dine_covers
    from checks where status = 'closed' and business_date = ${day}`);
  const r = rows[0]!;
  return { total: Number(r.total), dineTotal: Number(r.dine_total), dineCovers: r.dine_covers };
}

/** Saatlik ciro (closed_at) ve fiş sayısı (created_at). */
async function hourlyOf(tx: Tx, day: string, timeZone: string) {
  const { rows } = await tx.execute<{ hour: number; revenue: string; tickets: number }>(sql`
    select hour, sum(revenue)::bigint as revenue, sum(tickets)::int as tickets from (
      select extract(hour from closed_at at time zone ${timeZone})::int as hour, total as revenue, 0 as tickets
        from checks where status = 'closed' and closed_at is not null and business_date = ${day}
      union all
      select extract(hour from created_at at time zone ${timeZone})::int, 0, 1
        from orders where status <> 'cancelled' and business_date = ${day}
    ) x group by hour`);
  return new Map(rows.map((r) => [r.hour, { revenue: Number(r.revenue), tickets: r.tickets }]));
}

export const overview = (tenant: TenantContext, auth: AuthContext): Promise<Overview> =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    const now = new Date();
    const tz = tenant.timezone;
    const [settings] = await tx.select().from(tenantSettings);
    const startHour = settings?.dayStartHour ?? DEFAULT_DAY_START_HOUR;
    const target = settings?.ticketTargetMin ?? 15;
    const today = businessDate(now, startHour, tz);
    const lastWeek = addDays(today, -7);

    const current = await dayTotals(tx, today);
    const previous = await dayTotals(tx, lastWeek);
    const hoursToday = await hourlyOf(tx, today, tz);
    const hoursBefore = await hourlyOf(tx, lastWeek, tz);
    // İş günü sırasıyla, ilk ve son veri arasındaki saatler.
    const order = Array.from({ length: 24 }, (_, i) => (startHour + i) % 24);
    const used = order.map((h, i) => (hoursToday.has(h) || hoursBefore.has(h) ? i : -1)).filter((i) => i >= 0);
    const hourly = used.length
      ? order.slice(used[0], used[used.length - 1]! + 1).map((hour) => ({
          hour,
          revenue: hoursToday.get(hour)?.revenue ?? 0,
          tickets: hoursToday.get(hour)?.tickets ?? 0,
          lastWeekRevenue: hoursBefore.get(hour)?.revenue ?? 0,
          lastWeekTickets: hoursBefore.get(hour)?.tickets ?? 0,
        }))
      : [];

    const late = new Date(now.getTime() - target * 60_000).toISOString();
    const { rows: kitchenRows } = await tx.execute<{ new: number; preparing: number; ready: number; late: number }>(sql`
      select count(*) filter (where status = 'new')::int as new,
             count(*) filter (where status = 'preparing')::int as preparing,
             count(*) filter (where status = 'ready')::int as ready,
             count(*) filter (where status in ('new','preparing') and created_at < ${late})::int as late
      from orders where status in ('new','preparing','ready')`);
    const { rows: avgRows } = await tx.execute<{ avg: number | null }>(sql`
      select round(avg(extract(epoch from (ready_at - created_at)) / 60), 1)::float8 as avg
      from orders where business_date = ${today} and ready_at is not null and status <> 'cancelled'`);
    const { rows: openRows } = await tx.execute<{ total: string; seated_covers: number; occupied: number; covers: number }>(sql`
      select coalesce(sum(c.total) filter (where c.status = 'open'), 0)::bigint as total,
             coalesce(sum(c.party_size) filter (where c.status = 'open' and t.id is not null), 0)::int as seated_covers,
             count(distinct t.id) filter (where c.status = 'open')::int as occupied,
             coalesce(sum(c.party_size) filter (where c.channel = 'dine_in' and c.business_date = ${today}), 0)::int as covers
      from checks c
      left join dining_tables t on t.tenant_id = c.tenant_id and t.id = c.table_id and t.is_active
      where c.status = 'open' or (c.business_date = ${today} and c.status = 'closed')`);
    const [tables] = await tx
      .select({ n: sql<number>`count(*)::int`, seats: sql<number>`coalesce(sum(${diningTables.seats}), 0)::int` })
      .from(diningTables)
      .where(eq(diningTables.isActive, true));

    const upcoming = can(auth.role, 'reservations.read')
      ? await tx
          .select({ r: reservations, tableLabel: diningTables.label })
          .from(reservations)
          .leftJoin(diningTables, eq(diningTables.id, reservations.tableId))
          .where(
            and(
              inArray(reservations.status, ['pending', 'confirmed']),
              gte(reservations.startsAt, new Date(now.getTime() - 30 * 60_000)),
              lt(reservations.startsAt, businessDayRange(today, startHour, tz).to),
            ),
          )
          .orderBy(asc(reservations.startsAt))
          .limit(6)
      : [];

    const { rows: top } = await tx.execute<{ id: string; name: string; qty: number; revenue: string }>(sql`
      select i.product_id as id, p.name, sum(i.qty)::int as qty, sum(i.qty * i.unit_price)::bigint as revenue
      from orders o
      join order_items i on i.tenant_id = o.tenant_id and i.order_id = o.id and i.voided_at is null
      join products p on p.tenant_id = i.tenant_id and p.id = i.product_id
      where o.business_date = ${today} and o.status <> 'cancelled'
      group by i.product_id, p.name order by qty desc, revenue desc, p.name limit 5`);

    const low = can(auth.role, 'inventory.read')
      ? await tx
          .select()
          .from(ingredients)
          .where(and(eq(ingredients.isActive, true), sql`${ingredients.parLevel} > 0 and ${ingredients.onHand} < ${ingredients.parLevel}`))
          .orderBy(sql`${ingredients.onHand} / ${ingredients.parLevel}`, asc(ingredients.name))
          .limit(8)
      : [];

    const open = openRows[0]!;
    return {
      businessDate: today,
      revenue: current.total,
      revenueLastWeek: previous.total,
      openTotal: Number(open.total),
      covers: open.covers,
      coversGoal: settings?.coversGoal ?? 100,
      avgPerCover: current.dineCovers ? Math.round(current.dineTotal / current.dineCovers) : 0,
      hourly,
      kitchen: { ...kitchenRows[0]!, avgTicketMin: avgRows[0]!.avg },
      occupancy: { tables: tables!.n, occupied: open.occupied, seats: tables!.seats, seatedCovers: open.seated_covers },
      upcomingReservations: upcoming.map(({ r, tableLabel }) => ({
        id: r.id,
        guestId: r.guestId,
        guestName: r.guestName,
        phone: r.phone,
        partySize: r.partySize,
        tableId: r.tableId,
        tableLabel,
        startsAt: iso(r.startsAt),
        endsAt: iso(r.endsAt),
        status: r.status,
        source: r.source,
        note: r.note,
        allergies: r.allergies,
        createdAt: iso(r.createdAt),
      })),
      topProducts: top.map((r) => ({ productId: r.id, name: r.name, qty: r.qty, revenue: Number(r.revenue) })),
      lowStock: low.map((i) => ({ ingredientId: i.id, name: i.name, onHand: i.onHand, parLevel: i.parLevel, unit: i.unit })),
    };
  });
