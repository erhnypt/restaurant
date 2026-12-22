/**
 * Demo verisi: `demo` (90 gün geçmiş + bugünkü canlı servis) ve `ikinci` (küçük, deneme sürümünde).
 * Tekrar çalıştırılabilir: iki işletmeyi silip yeniden kurar. Üretimde çalışmaz.
 */
import { pathToFileURL } from 'node:url';
import { eq, inArray, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import pg from 'pg';
import { v7 as uuidv7 } from 'uuid';
import {
  addDays, addVat, anchorDayOf, businessDate, businessDayRange, computeCheckTotals, type Channel, type OrderStatus,
  type MovementType, type PaymentMethod, type Station,
} from '@sofra/shared';
import { loadConfig, loadEnvFile, ownerDatabaseUrl } from '../config';
import * as s from '../db/schema';
import { closePools, initPools } from '../db/pools';
import { withPlatform, type Tx } from '../db/withPlatform';
import { withTenant } from '../db/withTenant';
import { notify } from '../lib/notify';
import { hashPassword } from '../lib/password';
import { invalidateTenantCache } from '../plugins/tenant';
import {
  FIRST_NAMES, INGREDIENTS, LAST_NAMES, MENU, STAFF, SUPPLIERS, USERS, type CourseKind,
} from './seed-catalog';

export const DEMO_PASSWORD = 'demo-parola-2026';
export const DEMO_ADMIN = { email: 'admin@sofra.local', password: 'sofra-admin-2026', name: 'Demo Yönetici' };

const TZ = 'Europe/Istanbul';
const DAY_START = 5;
const HISTORY_DAYS = 90;
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Tekrarlanabilir sözde rastgele (mulberry32). */
function random(seed: number) {
  let a = seed;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!,
    chance: (p: number) => next() < p,
  };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

async function insertAll<T extends PgTable>(tx: Tx, table: T, rows: T['$inferInsert'][]): Promise<void> {
  for (let i = 0; i < rows.length; i += 500) await tx.insert(table).values(rows.slice(i, i + 500));
}

async function planByCode(tx: Tx, code: string) {
  const [plan] = await tx.select().from(s.plans).where(eq(s.plans.code, code));
  if (!plan) throw new Error(`Plan bulunamadı: ${code}`);
  return plan;
}

async function createAdmin(): Promise<void> {
  const passwordHash = await hashPassword(DEMO_ADMIN.password);
  await withPlatform(async (tx) => {
    const [existing] = await tx.select().from(s.platformAdmins).where(sql`lower(${s.platformAdmins.email}) = ${DEMO_ADMIN.email}`);
    if (existing) {
      await tx.update(s.platformAdmins).set({ passwordHash, isActive: true }).where(eq(s.platformAdmins.id, existing.id));
    } else await tx.insert(s.platformAdmins).values({ email: DEMO_ADMIN.email, name: DEMO_ADMIN.name, passwordHash });
  });
}

interface Product {
  id: string;
  kind: CourseKind;
  name: string;
  price: number;
  station: Station;
  cost: number;
  recipe: { ingredientId: string; qty: number }[];
}

interface Line {
  product: Product;
  qty: number;
}

interface OrderPlan {
  status: OrderStatus;
  at: number;
  lines: Line[];
  rush?: boolean;
  note?: string;
}

interface CheckPlan {
  day: string;
  channel: Channel;
  openedAt: number;
  closedAt: number | null;
  tableId: string | null;
  party: number;
  orders: OrderPlan[];
  billRequestedAt?: number;
  paidPart?: number;
  discountRate?: number;
  guest?: { id: string; name: string } | null;
  customerName?: string;
}

async function seedDemo(tenantId: string, userIds: Record<string, string>, now: Date): Promise<void> {
  const rnd = random(20260105);
  const today = businessDate(now, DAY_START, TZ);
  const nowMs = now.getTime();
  /** İş günü içinde yerel saat (05:00 öncesi için 24+ yazın). */
  const at = (day: string, hour: number, minute = 0) =>
    businessDayRange(day, DAY_START, TZ).from.getTime() + (hour - DAY_START) * HOUR + minute * MIN;
  const date = (ms: number) => new Date(ms);

  const staffIds = new Map<string, string>(STAFF.map((p) => [p[0], uuidv7()]));
  const waiters = STAFF.filter((p) => p[2] === 'Garson').map((p) => staffIds.get(p[0])!);

  // ── Katalog ──
  const supplierIds = SUPPLIERS.map(() => uuidv7());
  const ingredients = new Map(
    INGREDIENTS.map(([name, category, unit, cost, supplier]) => [
      name as string,
      { id: uuidv7(), name, category, unit, cost: cost * 100, supplierId: supplierIds[supplier]!, supplier, par: 0, onHand: 0 },
    ]),
  );
  const ingredientById = new Map([...ingredients.values()].map((i) => [i.id, i]));
  const categories = MENU.map((c, sort) => ({ id: uuidv7(), tenantId, name: c.category, sort }));
  const products: Product[] = [];
  const productRows: (typeof s.products.$inferInsert)[] = [];
  MENU.forEach((group, g) => {
    for (const p of group.products) {
      const recipe = p.recipe.map(([name, qty]) => ({ ingredientId: ingredients.get(name)!.id, qty }));
      const cost = Math.round(recipe.reduce((a, r) => a + r.qty * ingredientById.get(r.ingredientId)!.cost, 0));
      const id = uuidv7();
      products.push({ id, kind: group.kind, name: p.name, price: p.price * 100, station: p.station, cost, recipe });
      productRows.push({
        id, tenantId, categoryId: categories[g]!.id, name: p.name, price: p.price * 100, vatRateBp: 1000,
        station: p.station, prepMin: p.prep, tags: p.tags ?? [],
        soldOutOn: p.name === 'Ahtapot ızgara' ? today : null,
      });
    }
  });
  const soldOut = 'Ahtapot ızgara';
  const byKind = (kind: CourseKind) => products.filter((p) => p.kind === kind && p.name !== soldOut);
  const pool = { meze: byKind('meze'), starter: byKind('starter'), main: byKind('main'), dessert: byKind('dessert'), drink: byKind('drink') };

  const addLine = (lines: Line[], kind: CourseKind, count: number) => {
    for (let i = 0; i < count; i++) {
      const product = rnd.pick(pool[kind]);
      const line = lines.find((l) => l.product.id === product.id);
      if (line) line.qty++;
      else lines.push({ product, qty: 1 });
    }
  };
  const meal = (party: number): Line[] => {
    const lines: Line[] = [];
    addLine(lines, 'meze', Math.ceil(party / 2));
    if (rnd.chance(0.45)) addLine(lines, 'starter', Math.max(1, Math.floor(party / 2)));
    addLine(lines, 'main', Math.max(1, party - (rnd.chance(0.2) ? 1 : 0)));
    addLine(lines, 'drink', party);
    return lines;
  };
  const extras = (party: number): Line[] => {
    const lines: Line[] = [];
    if (rnd.chance(0.6)) addLine(lines, 'dessert', Math.max(1, Math.floor(party / 2)));
    addLine(lines, 'drink', Math.max(1, Math.floor(party / 2)));
    return lines;
  };

  // ── Salon ──
  const sectionDefs = [['İç Salon', 'S', 8], ['Bahçe', 'B', 6], ['Teras', 'T', 4]] as const;
  const sections = sectionDefs.map(([name], sort) => ({ id: uuidv7(), tenantId, name, sort }));
  const tables = sectionDefs.flatMap(([, prefix, count], k) =>
    Array.from({ length: count }, (_, i) => {
      const seats = i % 4 === 3 ? 6 : i % 2 ? 4 : 2;
      return {
        id: uuidv7(), tenantId, sectionId: sections[k]!.id, label: `${prefix}${i + 1}`, seats,
        shape: seats === 6 ? ('rect' as const) : seats === 2 ? ('round' as const) : ('square' as const),
        x: (i % 4) * 4, y: Math.floor(i / 4) * 4, w: seats === 6 ? 3 : 2, h: 2,
        assignedStaffId: waiters[k]!, needsCleaning: k === 1 && i === 5,
      };
    }),
  );

  // ── Misafirler ──
  const guests = Array.from({ length: 60 }, (_, i) => ({
    id: uuidv7(),
    tenantId,
    name: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 7 + Math.floor(i / 15)) % LAST_NAMES.length]}`,
    phone: `+90555010${String(1000 + i).slice(-4)}`,
    email: i % 3 === 0 ? `misafir${i + 1}@ornek.test` : null,
    allergies: i % 11 === 0 ? ['Yer fıstığı'] : i % 13 === 0 ? ['Kabuklu deniz ürünü'] : [],
    tags: i % 9 === 0 ? ['Düzenli'] : i % 10 === 0 ? ['Cam kenarı'] : [],
    notes: i % 17 === 0 ? 'Sessiz masa tercih ediyor.' : null,
    isVip: i % 12 === 0,
    createdAt: date(nowMs - (HISTORY_DAYS - (i % HISTORY_DAYS)) * DAY),
  }));

  // ── Adisyon planı ──
  const plan: CheckPlan[] = [];
  const perWeekday = [34, 20, 22, 25, 27, 38, 44]; // Pazar..Cumartesi
  const history = (day: string, openedAt: number, closeBy?: number) => {
    const roll = rnd.next();
    const channel: Channel = roll < 0.85 ? 'dine_in' : roll < 0.93 ? 'takeaway' : 'delivery';
    const party = channel === 'dine_in' ? rnd.pick([1, 2, 2, 2, 3, 3, 4, 4, 5, 6]) : 1;
    const guest = rnd.chance(0.18) ? rnd.pick(guests) : null;
    let closedAt = openedAt + rnd.int(45, 105) * MIN;
    if (closeBy !== undefined) closedAt = Math.min(closedAt, closeBy);
    const span = closedAt - openedAt;
    const orders: OrderPlan[] = [{ status: 'served', at: openedAt + Math.min(4 * MIN, span / 10), lines: meal(party) }];
    if (channel === 'dine_in' && rnd.chance(0.45)) {
      orders.push({ status: 'served', at: openedAt + span * 0.6, lines: extras(party) });
    }
    plan.push({
      day, channel, openedAt, closedAt, party, orders, guest,
      tableId: channel === 'dine_in' ? rnd.pick(tables).id : null,
      discountRate: rnd.chance(0.04) ? 0.1 : 0,
      customerName: channel === 'dine_in' ? undefined : (guest?.name ?? `${rnd.pick(FIRST_NAMES)} ${rnd.pick(LAST_NAMES)}`),
    });
  };

  for (let back = HISTORY_DAYS; back >= 1; back--) {
    const day = addDays(today, -back);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const count = perWeekday[weekday]! + rnd.int(-4, 4);
    for (let i = 0; i < count; i++) {
      const lunch = rnd.chance(0.38);
      history(day, at(day, lunch ? 12 : 18, rnd.int(0, lunch ? 170 : 260)));
    }
  }

  // Bugün kapananlar: 11:00 ile 45 dakika öncesi arası (erken saatte iş günü başından).
  const dayFrom = at(today, DAY_START);
  let from = at(today, 11);
  let until = nowMs - 45 * MIN;
  if (until - from < HOUR) {
    from = dayFrom;
    until = Math.max(dayFrom + 5 * MIN, nowMs - 10 * MIN);
  }
  const todayClosed = Math.max(3, Math.min(34, Math.round(((until - from) / HOUR) * 3.5)));
  for (let i = 0; i < todayClosed; i++) {
    const opened = from + Math.floor(rnd.next() * Math.max(until - from - 30 * MIN, MIN));
    history(today, opened, Math.max(opened + MIN, until));
  }

  // ── Canlı servis ──
  const ago = (minutes: number) => Math.max(dayFrom, nowMs - minutes * MIN);
  const simple = (kind: CourseKind, n: number) => {
    const lines: Line[] = [];
    addLine(lines, kind, n);
    return lines;
  };
  const live = (table: number | null, opened: number, party: number, orders: OrderPlan[], more: Partial<CheckPlan> = {}) =>
    plan.push({
      day: today, channel: 'dine_in', openedAt: ago(opened), closedAt: null, party, orders,
      tableId: table === null ? null : tables[table]!.id, ...more,
    });
  live(0, 6, 2, [{ status: 'new', at: ago(3), lines: meal(2) }]);
  live(1, 28, 4, [{ status: 'new', at: ago(22), lines: meal(4), note: 'Soslar ayrı gelsin.' }]);
  live(3, 20, 5, [{ status: 'preparing', at: ago(12), lines: meal(5) }]);
  live(5, 26, 3, [{ status: 'preparing', at: ago(19), lines: meal(3), rush: true }]);
  live(8, 34, 2, [{ status: 'ready', at: ago(16), lines: meal(2) }]);
  live(9, 55, 4, [
    { status: 'served', at: ago(48), lines: meal(4) },
    { status: 'ready', at: ago(9), lines: simple('dessert', 2) },
  ]);
  live(11, 82, 2, [{ status: 'served', at: ago(74), lines: meal(2) }], { billRequestedAt: ago(4), guest: guests[0] });
  live(14, 70, 6, [{ status: 'served', at: ago(62), lines: meal(6) }], { paidPart: 0.5 });
  live(null, 9, 1, [{ status: 'preparing', at: ago(7), lines: meal(2) }], { channel: 'takeaway', customerName: 'Nehir Poyraz' });

  // ── Adisyon, fiş, kalem, ödeme satırları ──
  plan.sort((a, b) => a.openedAt - b.openedAt);
  const checkRows: (typeof s.checks.$inferInsert)[] = [];
  const orderRows: (typeof s.orders.$inferInsert)[] = [];
  const itemRows: (typeof s.orderItems.$inferInsert)[] = [];
  const paymentRows: (typeof s.payments.$inferInsert)[] = [];
  const movements: (typeof s.stockMovements.$inferInsert)[] = [];
  const usageByDay = new Map<string, Map<string, number>>();
  const liveUsage: { orderId: string; at: number; usage: Map<string, number> }[] = [];
  const checkNumbers = new Map<string, number>();
  const orderNumbers = new Map<string, number>();
  const nextNo = (map: Map<string, number>, day: string) => {
    const n = (map.get(day) ?? 0) + 1;
    map.set(day, n);
    return n;
  };
  const method = (): PaymentMethod => {
    const r = rnd.next();
    return r < 0.24 ? 'cash' : r < 0.84 ? 'card' : r < 0.97 ? 'meal_card' : 'transfer';
  };

  for (const c of plan) {
    const checkId = uuidv7();
    const lines = c.orders.flatMap((o) => o.lines);
    const draft = lines.map((l) => ({ qty: l.qty, unitPrice: l.product.price, vatRateBp: 1000 }));
    const gross = computeCheckTotals(draft).subtotal;
    const totals = computeCheckTotals(draft, Math.round((gross * (c.discountRate ?? 0)) / 100) * 100);
    const closed = c.closedAt !== null;
    const paid = closed ? totals.total : Math.round((totals.total * (c.paidPart ?? 0)) / 100) * 100;
    checkRows.push({
      id: checkId, tenantId, number: nextNo(checkNumbers, c.day), businessDate: c.day, channel: c.channel,
      status: closed ? 'closed' : 'open', tableId: c.tableId, guestId: c.guest?.id ?? null,
      customerName: c.customerName ?? null,
      deliveryAddress: c.channel === 'delivery' ? 'İskele Sokak, No: 3' : null,
      serverStaffId: rnd.pick(waiters), partySize: c.party, openedAt: date(c.openedAt), createdAt: date(c.openedAt),
      billRequestedAt: c.billRequestedAt ? date(c.billRequestedAt) : null,
      closedAt: closed ? date(c.closedAt!) : null,
      subtotal: totals.subtotal, discount: totals.discount, discountReason: totals.discount ? 'İkram' : null,
      total: totals.total, taxTotal: totals.taxTotal, paidTotal: paid,
    });

    if (paid > 0) {
      const when = date(closed ? c.closedAt! : ago(5));
      const pay = (amount: number) =>
        paymentRows.push({ tenantId, checkId, method: method(), amount, receivedBy: userIds.cashier!, createdAt: when });
      if (closed && c.party > 1 && rnd.chance(0.1)) {
        const half = Math.floor(paid / 2);
        pay(half);
        pay(paid - half);
      } else pay(paid);
    }

    for (const o of c.orders) {
      const orderId = uuidv7();
      const started = o.status === 'new' ? null : Math.min(o.at + 2 * MIN, nowMs);
      const ready = o.status === 'ready' || o.status === 'served' ? Math.min(o.at + rnd.int(8, 17) * MIN, nowMs) : null;
      const served = o.status === 'served' ? Math.min(ready! + 2 * MIN, c.closedAt ?? nowMs) : null;
      orderRows.push({
        id: orderId, tenantId, checkId, number: nextNo(orderNumbers, c.day), businessDate: c.day, status: o.status,
        isRush: o.rush ?? false, note: o.note ?? null, createdBy: userIds.waiter!, createdAt: date(o.at),
        startedAt: started ? date(started) : null, readyAt: ready ? date(ready) : null,
        servedAt: served ? date(served) : null, stockDeductedAt: started ? date(started) : null,
      });
      const usage = new Map<string, number>();
      for (const l of o.lines) {
        itemRows.push({
          tenantId, orderId, productId: l.product.id, name: l.product.name, station: l.product.station, qty: l.qty,
          unitPrice: l.product.price, unitCost: l.product.cost, vatRateBp: 1000, createdAt: date(o.at),
        });
        for (const r of l.product.recipe) usage.set(r.ingredientId, (usage.get(r.ingredientId) ?? 0) + r.qty * l.qty);
      }
      if (!started) continue;
      if (c.day === today) liveUsage.push({ orderId, at: started, usage });
      else {
        const total = usageByDay.get(c.day) ?? new Map<string, number>();
        usageByDay.set(c.day, total);
        for (const [id, q] of usage) total.set(id, (total.get(id) ?? 0) + q);
      }
    }
  }

  // ── Stok: açılış sayımı, günlük tüketim, teslim alınan satın almalar ──
  for (const ing of ingredients.values()) {
    let used = 0;
    for (const day of usageByDay.values()) used += day.get(ing.id) ?? 0;
    const daily = used / HISTORY_DAYS;
    ing.par = Math.max(ing.unit === 'adet' ? 12 : 2, Math.ceil(daily * 2.5));
  }
  const move = (ingredientId: string, type: MovementType, delta: number, when: number, extra: Partial<typeof s.stockMovements.$inferInsert> = {}) => {
    const ing = ingredientById.get(ingredientId)!;
    ing.onHand = round3(ing.onHand + round3(delta));
    movements.push({
      tenantId, ingredientId, type, qtyDelta: round3(delta), unitCost: ing.cost, createdAt: date(when), ...extra,
    });
  };

  const purchaseOrders: (typeof s.purchaseOrders.$inferInsert)[] = [];
  const purchaseItems: (typeof s.purchaseOrderItems.$inferInsert)[] = [];
  const order = (
    supplier: number,
    status: 'draft' | 'ordered' | 'received',
    lines: { ingredientId: string; qty: number }[],
    createdAt: number,
    more: Partial<typeof s.purchaseOrders.$inferInsert> = {},
  ) => {
    const id = uuidv7();
    const total = lines.reduce((a, l) => a + Math.round(l.qty * ingredientById.get(l.ingredientId)!.cost), 0);
    purchaseOrders.push({
      id, tenantId, number: purchaseOrders.length + 1, supplierId: supplierIds[supplier]!, status, total,
      createdAt: date(createdAt), ...more,
    });
    for (const l of lines) {
      purchaseItems.push({
        tenantId, purchaseOrderId: id, ingredientId: l.ingredientId, qty: l.qty,
        unitCost: ingredientById.get(l.ingredientId)!.cost,
      });
    }
    return id;
  };

  const first = addDays(today, -HISTORY_DAYS);
  for (const ing of ingredients.values()) move(ing.id, 'count', ing.par * 2, at(first, 8), { note: 'Açılış sayımı' });
  for (let back = HISTORY_DAYS; back >= 1; back--) {
    const day = addDays(today, -back);
    SUPPLIERS.forEach((_, supplier) => {
      const low = [...ingredients.values()].filter((i) => i.supplier === supplier && i.onHand < i.par * 1.5);
      if (!low.length) return;
      const lines = low.map((i) => ({ ingredientId: i.id, qty: Math.ceil(i.par * 3 - i.onHand) }));
      const received = at(day, 9, 30);
      const id = order(supplier, 'received', lines, received - 2 * DAY, { expectedAt: date(received), receivedAt: date(received) });
      for (const l of lines) move(l.ingredientId, 'purchase', l.qty, received, { purchaseOrderId: id, userId: userIds.manager });
    });
    for (const [id, q] of usageByDay.get(day) ?? []) {
      move(id, 'sale', -q, at(day, 23, 50), { note: 'Gün sonu satış tüketimi' });
    }
  }
  for (const u of liveUsage) {
    for (const [id, q] of u.usage) move(id, 'sale', -q, u.at, { orderId: u.orderId, userId: userIds.kitchen });
  }
  // Panelde uyarı görünsün: birkaç malzeme azalmış, kalanlar yeterli.
  const lowNames = new Set(['Levrek fileto', 'Roka', 'Süzme yoğurt', 'Limon']);
  for (const ing of ingredients.values()) {
    const target = lowNames.has(ing.name) ? Math.floor(ing.par * 4) / 10 : Math.max(ing.onHand, ing.par * 1.6);
    const delta = round3(Math.ceil(target * 10) / 10 - ing.onHand);
    if (delta !== 0) move(ing.id, 'count', delta, Math.max(dayFrom, nowMs - 30 * MIN), { note: 'Sayım düzeltmesi', userId: userIds.manager });
  }
  const restock = (name: string) => ({ ingredientId: ingredients.get(name)!.id, qty: ingredients.get(name)!.par * 2 });
  order(0, 'ordered', [restock('Levrek fileto')], nowMs - 20 * HOUR, { expectedAt: date(nowMs + 18 * HOUR) });
  order(2, 'draft', [restock('Roka'), restock('Limon')], nowMs - 2 * HOUR);

  // ── Vardiyalar ──
  const shiftRows: (typeof s.shifts.$inferInsert)[] = [];
  for (let offset = -HISTORY_DAYS; offset <= 7; offset++) {
    const day = addDays(today, offset);
    STAFF.forEach(([name, , , , , evening], i) => {
      const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
      if (weekday === 1 + (i % 4) || (i % 2 === 0 && weekday === 5 - (i % 3))) return;
      shiftRows.push({
        tenantId, staffId: staffIds.get(name)!,
        startsAt: date(at(day, evening ? 16 : 10)), endsAt: date(at(day, evening ? 24 : 18, evening ? 15 : 0)),
        breakMin: 30,
      });
    });
  }

  // ── Rezervasyon ve bekleme listesi ──
  const reservationRows: (typeof s.reservations.$inferInsert)[] = [];
  const book = (
    guest: (typeof guests)[number],
    tableId: string | null,
    startsAt: number,
    status: 'pending' | 'confirmed' | 'completed' | 'no_show' | 'cancelled',
  ) =>
    reservationRows.push({
      tenantId, guestId: guest.id, guestName: guest.name, phone: guest.phone, partySize: rnd.int(2, 5), tableId,
      startsAt: date(startsAt), endsAt: date(startsAt + 2 * HOUR), status, allergies: guest.allergies,
      source: rnd.pick(['phone', 'phone', 'web', 'instagram', 'walk_in'] as const),
      note: rnd.chance(0.12) ? 'Doğum günü kutlaması.' : null,
      createdAt: date(Math.min(startsAt - rnd.int(1, 6) * DAY, nowMs - HOUR)),
    });
  let g = 0;
  const nextGuest = () => guests[g++ % guests.length]!;
  for (let back = 30; back >= 1; back--) {
    const day = addDays(today, -back);
    for (let i = 0; i < 4; i++) {
      const r = rnd.next();
      book(nextGuest(), tables[(i * 3 + back) % tables.length]!.id, at(day, 19, i * 15), r < 0.84 ? 'completed' : r < 0.92 ? 'no_show' : 'cancelled');
    }
  }
  // Bugün: boş masalara, şimdiden sonrasına.
  [2, 4, 6, 10, 12].forEach((table, i) => book(nextGuest(), tables[table]!.id, nowMs + (40 + i * 35) * MIN, i === 4 ? 'pending' : 'confirmed'));
  book(nextGuest(), null, nowMs + 100 * MIN, 'confirmed');
  for (let ahead = 1; ahead <= 13; ahead++) {
    const day = addDays(today, ahead);
    for (let i = 0; i < rnd.int(2, 5); i++) {
      book(nextGuest(), tables[(i * 4 + ahead) % tables.length]!.id, at(day, 19 + (i % 3), 0), i === 3 ? 'pending' : 'confirmed');
    }
  }
  const waitlist = [
    { guestName: 'Ozan Meltem', partySize: 2, quotedMin: 15, minutes: 12 },
    { guestName: 'Pelin Turunç', partySize: 4, quotedMin: 25, minutes: 8 },
    { guestName: 'Umut Fidan', partySize: 3, quotedMin: 30, minutes: 3 },
  ].map(({ minutes, ...w }) => ({ ...w, tenantId, createdAt: date(nowMs - minutes * MIN) }));

  // ── Yazma ──
  await withTenant(tenantId, null, async (tx) => {
    await insertAll(tx, s.staffMembers, STAFF.map(([name, department, title, wage, color]) => ({
      id: staffIds.get(name)!, tenantId, name, department, title, color, hourlyWage: wage * 100,
    })));
    for (const u of USERS) {
      if (u.staff) await tx.update(s.users).set({ staffId: staffIds.get(u.staff)! }).where(eq(s.users.id, userIds[u.role]!));
    }
    await insertAll(tx, s.shifts, shiftRows);
    await insertAll(tx, s.sections, sections);
    await insertAll(tx, s.diningTables, tables);
    await insertAll(tx, s.menuCategories, categories);
    await insertAll(tx, s.products, productRows);
    await insertAll(tx, s.suppliers, SUPPLIERS.map(([name, contact, leadDays], i) => ({
      id: supplierIds[i]!, tenantId, name, contact, leadDays, phone: `+90232000${String(1100 + i)}`,
    })));
    await insertAll(tx, s.ingredients, [...ingredients.values()].map((i) => ({
      id: i.id, tenantId, name: i.name, category: i.category, unit: i.unit, unitCost: i.cost, onHand: i.onHand,
      parLevel: i.par, supplierId: i.supplierId,
    })));
    await insertAll(tx, s.recipeItems, products.flatMap((p) =>
      p.recipe.map((r) => ({ tenantId, productId: p.id, ingredientId: r.ingredientId, qty: r.qty }))));
    await insertAll(tx, s.guests, guests);
    await insertAll(tx, s.reservations, reservationRows);
    await insertAll(tx, s.checks, checkRows);
    await insertAll(tx, s.waitlistEntries, waitlist);
    await insertAll(tx, s.orders, orderRows);
    await insertAll(tx, s.orderItems, itemRows);
    await insertAll(tx, s.payments, paymentRows);
    await insertAll(tx, s.purchaseOrders, purchaseOrders);
    await insertAll(tx, s.purchaseOrderItems, purchaseItems);
    await insertAll(tx, s.stockMovements, movements);
    await insertAll(tx, s.counters, [
      { tenantId, kind: 'check', businessDate: today, value: checkNumbers.get(today) ?? 0 },
      { tenantId, kind: 'order', businessDate: today, value: orderNumbers.get(today) ?? 0 },
      { tenantId, kind: 'purchase_order', businessDate: '1970-01-01', value: purchaseOrders.length },
    ]);
    const entry = (minutes: number, role: string, action: string, entityType: string, data: Record<string, unknown>) => ({
      tenantId, actorType: 'user' as const, actorId: userIds[role]!, actorName: USERS.find((u) => u.role === role)!.name,
      action, entityType, data, createdAt: date(nowMs - minutes * MIN),
    });
    await insertAll(tx, s.auditLogs, [
      entry(4 * 24 * 60, 'owner', 'settings.updated', 'settings', { fields: ['coversGoal'] }),
      entry(26 * 60, 'manager', 'menu.price_changed', 'product', { name: 'Kalamar tava' }),
      entry(20 * 60, 'manager', 'purchase_order.ordered', 'purchase_order', {}),
      entry(190, 'manager', 'menu.sold_out', 'product', { name: soldOut }),
      entry(95, 'cashier', 'check.discounted', 'check', { reason: 'İkram' }),
      entry(52, 'waiter', 'check.moved', 'check', {}),
      entry(30, 'manager', 'inventory.count', 'ingredient', { name: 'Roka' }),
    ]);
  });
}

async function createTenant(opts: {
  slug: string;
  name: string;
  planCode: string;
  trial: boolean;
  paidThrough: Date;
  createdAt: Date;
  settings: Partial<typeof s.tenantSettings.$inferInsert>;
  users: { role: (typeof USERS)[number]['role']; email: string; name: string }[];
  history: boolean;
}): Promise<{ tenantId: string; userIds: Record<string, string> }> {
  const tenantId = uuidv7();
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const userIds = Object.fromEntries(opts.users.map((u) => [u.role, uuidv7()]));
  const vatBp = loadConfig().SAAS_VAT_BP;
  await withPlatform(async (tx) => {
    const plan = await planByCode(tx, opts.planCode);
    await tx.insert(s.tenants).values({ id: tenantId, slug: opts.slug, name: opts.name, createdAt: opts.createdAt });
    await tx.insert(s.tenantSettings).values({ tenantId, ...opts.settings });
    const subscriptionId = uuidv7();
    await tx.insert(s.subscriptions).values({
      id: subscriptionId, tenantId, planId: plan.id, status: opts.trial ? 'trialing' : 'active', isTrial: opts.trial,
      paidThrough: opts.paidThrough, anchorDay: anchorDayOf(opts.paidThrough, TZ), priceMonthly: plan.priceMonthly,
    });
    await tx.insert(s.users).values(
      opts.users.map((u) => ({ id: userIds[u.role]!, tenantId, email: u.email, name: u.name, role: u.role, passwordHash })),
    );
    if (!opts.history) return;
    // İki ödenmiş dönem.
    for (const back of [2, 1]) {
      const periodStart = new Date(opts.paidThrough.getTime() - back * 30 * DAY);
      const periodEnd = new Date(periodStart.getTime() + 30 * DAY);
      const invoiceId = uuidv7();
      const amounts = addVat(plan.priceMonthly, vatBp);
      const { rows } = await tx.execute<{ n: string }>(sql`select nextval('invoice_number_seq') as n`);
      await tx.insert(s.invoices).values({
        id: invoiceId, tenantId, subscriptionId, status: 'paid', planName: plan.name, ...amounts,
        number: `SFR-${periodStart.getUTCFullYear()}-${String(rows[0]!.n).padStart(6, '0')}`,
        periodStart, periodEnd, dueAt: periodStart, paidAt: periodStart, createdAt: new Date(periodStart.getTime() - 7 * DAY),
      });
      await tx.insert(s.billingPayments).values({
        tenantId, invoiceId, provider: 'manual', method: 'bank_transfer', amount: amounts.total, paidAt: periodStart,
        reference: 'DEMO',
      });
    }
  });
  return { tenantId, userIds };
}

/** Havuzlar açık olmalı (`initPools`). */
export async function seed(now = new Date()): Promise<void> {
  if (process.env.NODE_ENV === 'production') throw new Error('Seed üretimde çalıştırılamaz.');
  await withPlatform(async (tx) => {
    const old = await tx.delete(s.tenants).where(inArray(s.tenants.slug, ['demo', 'ikinci'])).returning({ id: s.tenants.id });
    // Çalışan API eski kiracı kimliğini önbellekte tutmasın (yoksa 30 sn giriş yapılamaz).
    for (const { id } of old) await notify(tx, id, 'settings');
  });
  invalidateTenantCache();
  await createAdmin();

  const demo = await createTenant({
    slug: 'demo',
    name: 'Zeytin Gölgesi',
    planCode: 'business',
    trial: false,
    paidThrough: new Date(now.getTime() + 18 * DAY),
    createdAt: new Date(now.getTime() - 120 * DAY),
    users: USERS,
    history: true,
    settings: {
      address: 'Çınarlı Mahallesi, İskele Sokak No: 14, Urla / İzmir',
      phone: '+902320000014',
      email: 'merhaba@zeytingolgesi.test',
      coversGoal: 110,
      openingHours: Object.fromEntries(
        (['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const).map((d) => [d, [{ open: '11:00', close: '23:45' }]]),
      ),
    },
  });
  await seedDemo(demo.tenantId, demo.userIds, now);

  const second = await createTenant({
    slug: 'ikinci',
    name: 'Köşe Çayevi',
    planCode: 'starter',
    trial: true,
    paidThrough: new Date(now.getTime() + 9 * DAY),
    createdAt: new Date(now.getTime() - 5 * DAY),
    users: [
      { role: 'owner', email: 'sahip@ikinci.test', name: 'Lale Kestane' },
      { role: 'waiter', email: 'garson@ikinci.test', name: 'Koray Ilgın' },
    ],
    history: false,
    settings: { phone: '+902320000015' },
  });
  await withTenant(second.tenantId, null, async (tx) => {
    const tenantId = second.tenantId;
    const sectionId = uuidv7();
    await tx.insert(s.sections).values({ id: sectionId, tenantId, name: 'Bahçe' });
    await tx.insert(s.diningTables).values(
      Array.from({ length: 6 }, (_, i) => ({ tenantId, sectionId, label: `M${i + 1}`, seats: 4, x: (i % 3) * 4, y: Math.floor(i / 3) * 4 })),
    );
    const categoryId = uuidv7();
    await tx.insert(s.menuCategories).values({ id: categoryId, tenantId, name: 'İçecek ve Atıştırmalık' });
    await tx.insert(s.products).values(
      ([['Demleme çay', 30], ['Türk kahvesi', 85], ['Ev limonatası', 95], ['Peynirli gözleme', 160]] as const).map(
        ([name, price]) => ({
          tenantId, categoryId, name, price: price * 100, vatRateBp: 1000, station: name.includes('gözleme') ? ('hot' as const) : ('bar' as const),
        }),
      ),
    );
  });
  invalidateTenantCache();
  // Toplu yüklemeden sonra planlayıcı istatistikleri eskidir; autovacuum yetişene kadar rapor sorguları dakikalar sürebilir.
  const owner = new pg.Client({ connectionString: ownerDatabaseUrl() });
  await owner.connect();
  await owner.query('analyze');
  await owner.end();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  loadEnvFile();
  const config = loadConfig();
  if (config.NODE_ENV === 'production') {
    console.error('Seed üretimde çalıştırılamaz.');
    process.exit(1);
  }
  initPools({ appUrl: config.DATABASE_URL_APP, platformUrl: config.DATABASE_URL_PLATFORM, max: 4 });
  // --if-missing: demo verisi zaten varsa dokunma (yerel kurulum her açılışta çağırır). `ikinci` en son kurulur.
  if (process.argv.includes('--if-missing')) {
    const found = await withPlatform((tx) => tx.select({ id: s.tenants.id }).from(s.tenants).where(eq(s.tenants.slug, 'ikinci')));
    if (found.length) {
      await closePools();
      console.log('Demo verisi zaten var; atlandı.');
      process.exit(0);
    }
  }
  const started = Date.now();
  await seed();
  await closePools();
  console.log(`Demo verisi hazır (${((Date.now() - started) / 1000).toFixed(1)} sn).`);
  console.log(`  İşletme : demo  (${USERS.map((u) => u.email).join(', ')})`);
  console.log('  İşletme : ikinci  (sahip@ikinci.test, garson@ikinci.test)');
  console.log(`  Şifre   : ${DEMO_PASSWORD}`);
  console.log(`  Platform: ${DEMO_ADMIN.email} / ${DEMO_ADMIN.password}  (admin.localhost)`);
}
