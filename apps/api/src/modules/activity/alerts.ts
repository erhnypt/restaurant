import { and, asc, eq, gt, inArray, isNull, lt, sql } from 'drizzle-orm';
import { businessDate, businessDayRange, can, computeSubscription, DEFAULT_DAY_START_HOUR } from '@sofra/shared';
import { ingredients, orders, products, reservations, tenantSettings } from '../../db/schema';
import { withTenant } from '../../db/withTenant';
import type { AuthContext, TenantContext } from '../../types';

interface Alert {
  type: 'low_stock' | 'late_ticket' | 'sold_out' | 'unassigned_reservation' | 'subscription';
  severity: 'info' | 'warning' | 'danger';
  title: string;
  entityId: string | null;
  at: string;
}

const RANK = { danger: 0, warning: 1, info: 2 };
const PER_TYPE = 20;

function subscriptionAlert(tenant: TenantContext, auth: AuthContext, now: Date): Alert | null {
  const state = computeSubscription(tenant.subscription, now);
  // Fatura bilgisi owner'ındır; diğerleri yalnızca yazma kapandığında haberdar edilir.
  if (state.access === 'full' && !can(auth.role, 'billing.read')) return null;
  let title: string | null = null;
  if (state.status === 'past_due') title = `Ödeme gecikti; ${state.daysLeft} gün sonra hesap salt okunur olacak.`;
  else if (state.status === 'read_only') title = 'Abonelik ödemesi gecikti; hesap salt okunur.';
  else if (state.status === 'cancelled') title = 'Abonelik iptal edildi.';
  else if (state.status === 'trialing' && state.daysLeft <= 3) title = `Deneme süresinin bitmesine ${state.daysLeft} gün kaldı.`;
  if (!title) return null;
  return {
    type: 'subscription',
    severity: state.access === 'full' ? 'warning' : 'danger',
    title,
    entityId: null,
    at: tenant.subscription.paidThrough.toISOString(),
  };
}

export const alerts = (tenant: TenantContext, auth: AuthContext): Promise<Alert[]> =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    const now = new Date();
    const [settings] = await tx.select().from(tenantSettings);
    const prefs = settings?.notificationPrefs ?? {};
    const hour = settings?.dayStartHour ?? DEFAULT_DAY_START_HOUR;
    const today = businessDate(now, hour, tenant.timezone);
    const out: Alert[] = [];

    const sub = subscriptionAlert(tenant, auth, now);
    if (sub) out.push(sub);

    if (can(auth.role, 'orders.read') && prefs.lateTicket !== false) {
      const before = new Date(now.getTime() - (settings?.ticketTargetMin ?? 15) * 60_000);
      const rows = await tx
        .select()
        .from(orders)
        .where(and(inArray(orders.status, ['new', 'preparing']), lt(orders.createdAt, before)))
        .orderBy(asc(orders.createdAt))
        .limit(PER_TYPE);
      for (const o of rows) {
        const minutes = Math.floor((now.getTime() - o.createdAt.getTime()) / 60_000);
        out.push({
          type: 'late_ticket', severity: 'danger', title: `${o.number} numaralı fiş ${minutes} dakikadır bekliyor.`,
          entityId: o.id, at: o.createdAt.toISOString(),
        });
      }
    }

    if (can(auth.role, 'inventory.read') && prefs.lowStock !== false) {
      const rows = await tx
        .select()
        .from(ingredients)
        .where(and(eq(ingredients.isActive, true), gt(ingredients.parLevel, 0), sql`${ingredients.onHand} < ${ingredients.parLevel}`))
        .orderBy(sql`${ingredients.onHand} / ${ingredients.parLevel}`, asc(ingredients.name))
        .limit(PER_TYPE);
      for (const i of rows) {
        out.push({
          type: 'low_stock',
          severity: i.onHand <= 0 ? 'danger' : 'warning',
          title: i.onHand <= 0 ? `${i.name} tükendi.` : `${i.name} azaldı.`,
          entityId: i.id,
          at: i.updatedAt.toISOString(),
        });
      }
    }

    if (can(auth.role, 'menu.read') && prefs.soldOut !== false) {
      const rows = await tx
        .select()
        .from(products)
        .where(and(eq(products.isActive, true), eq(products.soldOutOn, today)))
        .orderBy(asc(products.name))
        .limit(PER_TYPE);
      for (const p of rows) {
        out.push({ type: 'sold_out', severity: 'info', title: `${p.name} bugün için tükendi.`, entityId: p.id, at: p.updatedAt.toISOString() });
      }
    }

    if (can(auth.role, 'reservations.read')) {
      const rows = await tx
        .select()
        .from(reservations)
        .where(
          and(
            inArray(reservations.status, ['pending', 'confirmed']),
            isNull(reservations.tableId),
            gt(reservations.startsAt, new Date(now.getTime() - 60 * 60_000)),
            lt(reservations.startsAt, businessDayRange(today, hour, tenant.timezone).to),
          ),
        )
        .orderBy(asc(reservations.startsAt))
        .limit(PER_TYPE);
      for (const r of rows) {
        out.push({
          type: 'unassigned_reservation', severity: 'warning', title: `${r.guestName} rezervasyonuna masa atanmadı.`,
          entityId: r.id, at: r.startsAt.toISOString(),
        });
      }
    }

    return out.sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  });
