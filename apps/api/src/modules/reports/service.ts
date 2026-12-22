/**
 * Raporlar. Ciro = kapanmış adisyonların toplamı, iş gününe göre. Kuver = salon (dine_in) kişi sayısı.
 * Gıda maliyeti kapanmış adisyonların iptal edilmemiş kalemlerinden, işçilik başlamış vardiyalardan.
 */
import { and, gte, lt, sql } from 'drizzle-orm';
import { addDays, businessDate, businessDayRange, DEFAULT_DAY_START_HOUR } from '@sofra/shared';
import { shifts, tenantSettings } from '../../db/schema';
import { withTenant, type Tx } from '../../db/withTenant';
import type { AuthContext, TenantContext } from '../../types';
import { pointBalances } from '../checks/points';

const run = <T>(t: TenantContext, a: AuthContext, fn: (tx: Tx) => Promise<T>) => withTenant(t.id, a.userId, fn);

export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

interface DayRow extends Record<string, unknown> {
  date: string;
  total: number;
  checks: number;
  covers: number;
  dine_total: number;
  tax: number;
}

async function closedByDay(tx: Tx, from: string, to: string): Promise<Map<string, DayRow>> {
  const { rows } = await tx.execute<DayRow>(sql`
    select business_date::text as date,
           coalesce(sum(total), 0)::bigint as total,
           count(*)::int as checks,
           coalesce(sum(party_size) filter (where channel = 'dine_in'), 0)::int as covers,
           coalesce(sum(total) filter (where channel = 'dine_in'), 0)::bigint as dine_total,
           coalesce(sum(tax_total), 0)::bigint as tax
    from checks
    where status = 'closed' and business_date between ${from} and ${to}
    group by business_date`);
  return new Map(rows.map((r) => [r.date, { ...r, total: Number(r.total), dine_total: Number(r.dine_total), tax: Number(r.tax) }]));
}

const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((a, r) => a + pick(r), 0);

const totalsOf = (rows: { total: number; checks: number; covers: number }[]) => ({
  total: sum(rows, (r) => r.total),
  checks: sum(rows, (r) => r.checks),
  covers: sum(rows, (r) => r.covers),
});

export const sales = (t: TenantContext, a: AuthContext, from: string, to: string) =>
  run(t, a, async (tx) => {
    const found = await closedByDay(tx, from, to);
    const dates = daysBetween(from, to);
    const days = dates.map((date) => {
      const r = found.get(date);
      return { date, total: r?.total ?? 0, checks: r?.checks ?? 0, covers: r?.covers ?? 0 };
    });
    const previous = await closedByDay(tx, addDays(from, -dates.length), addDays(from, -1));
    const totals = totalsOf(days);
    const dineTotal = sum([...found.values()], (r) => r.dine_total);
    const best = days.reduce<(typeof days)[number] | null>((b, d) => (d.total > (b?.total ?? 0) ? d : b), null);
    return {
      from,
      to,
      ...totals,
      avgPerCover: totals.covers ? Math.round(dineTotal / totals.covers) : 0,
      days,
      previous: totalsOf([...previous.values()]),
      bestDay: best ? { date: best.date, total: best.total } : null,
    };
  });

export const channels = (t: TenantContext, a: AuthContext, from: string, to: string) =>
  run(t, a, async (tx) => {
    const { rows } = await tx.execute<{ channel: string; total: string; checks: number }>(sql`
      select channel, sum(total)::bigint as total, count(*)::int as checks
      from checks where status = 'closed' and business_date between ${from} and ${to}
      group by channel`);
    return {
      data: (['dine_in', 'takeaway', 'delivery'] as const).map((channel) => {
        const r = rows.find((x) => x.channel === channel);
        return { channel, total: Number(r?.total ?? 0), checks: r?.checks ?? 0 };
      }),
    };
  });

export const heatmap = (t: TenantContext, a: AuthContext, from: string, to: string) =>
  run(t, a, async (tx) => {
    const { rows } = await tx.execute<{ weekday: number; hour: number; total: string; checks: number }>(sql`
      select (extract(isodow from business_date)::int - 1) as weekday,
             extract(hour from closed_at at time zone ${t.timezone})::int as hour,
             sum(total)::bigint as total, count(*)::int as checks
      from checks
      where status = 'closed' and closed_at is not null and business_date between ${from} and ${to}
      group by 1, 2 order by 1, 2`);
    return { cells: rows.map((r) => ({ ...r, total: Number(r.total) })) };
  });

export const primeCost = (t: TenantContext, a: AuthContext, from: string, to: string) =>
  run(t, a, async (tx) => {
    const closed = await closedByDay(tx, from, to);
    const { rows: food } = await tx.execute<{ date: string; cost: string }>(sql`
      select c.business_date::text as date, sum(i.qty * i.unit_cost)::bigint as cost
      from checks c
      join orders o on o.tenant_id = c.tenant_id and o.check_id = c.id and o.status <> 'cancelled'
      join order_items i on i.tenant_id = o.tenant_id and i.order_id = o.id and i.voided_at is null
      where c.status = 'closed' and c.business_date between ${from} and ${to}
      group by c.business_date`);
    const foodByDay = new Map(food.map((r) => [r.date, Number(r.cost)]));

    const [settings] = await tx.select({ hour: tenantSettings.dayStartHour }).from(tenantSettings);
    const hour = settings?.hour ?? DEFAULT_DAY_START_HOUR;
    const worked = await tx
      .select({ startsAt: shifts.startsAt, endsAt: shifts.endsAt, breakMin: shifts.breakMin, wage: shifts.hourlyWage })
      .from(shifts)
      .where(
        and(
          gte(shifts.startsAt, businessDayRange(from, hour, t.timezone).from),
          lt(shifts.startsAt, businessDayRange(to, hour, t.timezone).to),
          lt(shifts.startsAt, new Date()),
        ),
      );
    const laborByDay = new Map<string, number>();
    for (const s of worked) {
      const hours = (s.endsAt.getTime() - s.startsAt.getTime()) / 3_600_000 - s.breakMin / 60;
      const date = businessDate(s.startsAt, hour, t.timezone);
      laborByDay.set(date, (laborByDay.get(date) ?? 0) + Math.round(Math.max(hours, 0) * s.wage));
    }

    const days = daysBetween(from, to).map((date) => {
      const c = closed.get(date);
      return {
        date,
        netRevenue: c ? c.total - c.tax : 0,
        foodCost: foodByDay.get(date) ?? 0,
        laborCost: laborByDay.get(date) ?? 0,
      };
    });
    const netRevenue = sum(days, (d) => d.netRevenue);
    const foodCost = sum(days, (d) => d.foodCost);
    const laborCost = sum(days, (d) => d.laborCost);
    const bp = (v: number) => (netRevenue > 0 ? Math.round((v * 10_000) / netRevenue) : 0);
    return {
      netRevenue,
      foodCost,
      laborCost,
      primeCost: foodCost + laborCost,
      foodCostBp: bp(foodCost),
      laborCostBp: bp(laborCost),
      primeCostBp: bp(foodCost + laborCost),
      days,
    };
  });

/** revenue: KDV dahil, adisyon indirimi öncesi. margin = KDV hariç ciro − gıda maliyeti. */
export const products = (t: TenantContext, a: AuthContext, from: string, to: string) =>
  run(t, a, async (tx) => {
    const { rows } = await tx.execute<{ id: string; name: string; qty: number; revenue: string; cost: string; vat: string }>(sql`
      select i.product_id as id, p.name,
             sum(i.qty)::int as qty,
             sum(i.qty * i.unit_price)::bigint as revenue,
             sum(i.qty * i.unit_cost)::bigint as cost,
             sum(round(i.qty * i.unit_price * i.vat_rate_bp::numeric / (10000 + i.vat_rate_bp)))::bigint as vat
      from checks c
      join orders o on o.tenant_id = c.tenant_id and o.check_id = c.id and o.status <> 'cancelled'
      join order_items i on i.tenant_id = o.tenant_id and i.order_id = o.id and i.voided_at is null
      join products p on p.tenant_id = i.tenant_id and p.id = i.product_id
      where c.status = 'closed' and c.business_date between ${from} and ${to}
      group by i.product_id, p.name
      order by revenue desc, p.name`);
    const { rows: off } = await tx.execute<{ discount: string }>(sql`
      select coalesce(sum(discount), 0)::bigint as discount
      from checks where status = 'closed' and business_date between ${from} and ${to}`);
    return {
      discount: Number(off[0]!.discount),
      data: rows.map((r) => ({
        productId: r.id,
        name: r.name,
        qty: r.qty,
        revenue: Number(r.revenue),
        foodCost: Number(r.cost),
        margin: Number(r.revenue) - Number(r.vat) - Number(r.cost),
      })),
    };
  });

export const customers = (t: TenantContext, a: AuthContext, from: string, to: string) =>
  run(t, a, async (tx) => {
    const { rows } = await tx.execute<{ id: string; name: string; phone: string | null; visits: number; total: string; last: string }>(sql`
      select g.id, g.name, g.phone, count(*)::int as visits, sum(c.total)::bigint as total,
             max(c.business_date)::text as last
      from checks c
      join guests g on g.tenant_id = c.tenant_id and g.id = c.guest_id and g.anonymized_at is null
      where c.status = 'closed' and c.business_date between ${from} and ${to}
      group by g.id, g.name, g.phone
      order by total desc, g.name
      limit 100`);
    const { rows: favourites } = await tx.execute<{ guest: string; name: string; qty: number }>(sql`
      select c.guest_id as guest, i.name, sum(i.qty)::int as qty
      from checks c
      join orders o on o.tenant_id = c.tenant_id and o.check_id = c.id and o.status <> 'cancelled'
      join order_items i on i.tenant_id = o.tenant_id and i.order_id = o.id and i.voided_at is null
      where c.status = 'closed' and c.guest_id is not null and c.business_date between ${from} and ${to}
      group by c.guest_id, i.name
      order by qty desc, i.name`);
    const { rows: split } = await tx.execute<{ linked: string; unlinked: string }>(sql`
      select coalesce(sum(c.total) filter (where g.id is not null), 0)::bigint as linked,
             coalesce(sum(c.total) filter (where g.id is null), 0)::bigint as unlinked
      from checks c
      left join guests g on g.tenant_id = c.tenant_id and g.id = c.guest_id and g.anonymized_at is null
      where c.status = 'closed' and c.business_date between ${from} and ${to}`);
    const points = await pointBalances(tx, rows.map((r) => r.id));
    return {
      data: rows.map((r) => ({
        guestId: r.id,
        name: r.name,
        phone: r.phone,
        visits: r.visits,
        total: Number(r.total),
        lastDate: r.last,
        points: points.get(r.id) ?? 0,
        topProducts: favourites.filter((f) => f.guest === r.id).slice(0, 3).map(({ name, qty }) => ({ name, qty })),
      })),
      linkedTotal: Number(split[0]!.linked),
      unlinkedTotal: Number(split[0]!.unlinked),
    };
  });
