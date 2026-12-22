/**
 * Sabit veri, elle hesaplanmış beklenen değerler (Istanbul = UTC+3, iş günü 05:00).
 *
 * 2025-03-03 Pazartesi: salon 2 kişi 110,00 (KDV 10,00); gel-al 55,00 (KDV 5,00)
 * 2025-03-04 Salı     : salon 4 kişi 220,00 (KDV 20,00), 01:30 yerelde kapanır; iptal edilen adisyon sayılmaz
 * 2025-03-01 Cumartesi: önceki dönem, 33,00
 */
import { v7 as uuidv7 } from 'uuid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as s from '../../../src/db/schema';
import { withTenant } from '../../../src/db/withTenant';
import type { App } from '../../../src/types';
import { createTestApp, createTestTenant, injectAs, loginAs, type Session, type TestTenant } from '../../helpers';

let app: App;
let t: TestTenant;
let owner: Session;
const range = 'from=2025-03-03&to=2025-03-04';
const product = uuidv7();

async function get<T = Record<string, unknown>>(url: string, session = owner): Promise<T> {
  const res = await injectAs(app, session, { url });
  expect(res.statusCode, res.body).toBe(200);
  return res.json() as T;
}

beforeAll(async () => {
  app = await createTestApp();
  t = await createTestTenant();
  owner = await loginAs(app, t);
  const tenantId = t.id;
  await withTenant(tenantId, null, async (tx) => {
    const category = uuidv7();
    await tx.insert(s.menuCategories).values({ id: category, tenantId, name: 'Ana' });
    await tx.insert(s.products).values({
      id: product, tenantId, categoryId: category, name: 'Güveç', price: 5500, vatRateBp: 1000, station: 'hot',
    });
    let n = 0;
    const check = async (
      day: string, channel: 'dine_in' | 'takeaway', party: number, qty: number, closedAt: string, status: 'closed' | 'void' = 'closed',
    ) => {
      const id = uuidv7();
      const orderId = uuidv7();
      const total = qty * 5500;
      n++;
      await tx.insert(s.checks).values({
        id, tenantId, number: n, businessDate: day, channel, status, partySize: party, closedAt: new Date(closedAt),
        subtotal: total, total, taxTotal: total / 11, paidTotal: total,
      });
      await tx.insert(s.orders).values({ id: orderId, tenantId, checkId: id, number: n, businessDate: day, status: 'served' });
      await tx.insert(s.orderItems).values({
        tenantId, orderId, productId: product, name: 'Güveç', station: 'hot', qty, unitPrice: 5500, unitCost: 2000, vatRateBp: 1000,
      });
      // Void edilen kalem hiçbir rapora girmez.
      await tx.insert(s.orderItems).values({
        tenantId, orderId, productId: product, name: 'Güveç', station: 'hot', qty: 9, unitPrice: 5500, unitCost: 2000,
        vatRateBp: 1000, voidedAt: new Date(),
      });
    };
    await check('2025-03-03', 'dine_in', 2, 2, '2025-03-03T10:00:00Z');
    await check('2025-03-03', 'takeaway', 1, 1, '2025-03-03T11:00:00Z');
    await check('2025-03-04', 'dine_in', 4, 4, '2025-03-04T22:30:00Z'); // 5 Mart 01:30 yerel
    await check('2025-03-04', 'dine_in', 5, 5, '2025-03-04T12:00:00Z', 'void');
    await tx.insert(s.checks).values({
      tenantId, number: 99, businessDate: '2025-03-01', channel: 'dine_in', status: 'closed', partySize: 1,
      closedAt: new Date('2025-03-01T12:00:00Z'), total: 3300, taxTotal: 300,
    });
    // 8 saat - 30 dk mola = 7,5 saat × 10,00 = 75,00
    const staff = uuidv7();
    await tx.insert(s.staffMembers).values({ id: staff, tenantId, name: '=HYPERLINK("x")', department: 'service', hourlyWage: 1000 });
    await tx.insert(s.shifts).values({
      tenantId, staffId: staff, startsAt: new Date('2025-03-03T07:00:00Z'), endsAt: new Date('2025-03-03T15:00:00Z'), breakMin: 30,
    });
    await tx.insert(s.guests).values({
      tenantId, name: '=cmd|calc', phone: '+905550001122', notes: 'a;b "c"', createdAt: new Date('2025-03-03T09:00:00Z'),
    });
  });
});
afterAll(() => app.close());

describe('raporlar', () => {
  it('satış', async () => {
    expect(await get(`/reports/sales?${range}`)).toEqual({
      from: '2025-03-03',
      to: '2025-03-04',
      total: 38500,
      checks: 3,
      covers: 6,
      avgPerCover: 5500,
      days: [
        { date: '2025-03-03', total: 16500, checks: 2, covers: 2 },
        { date: '2025-03-04', total: 22000, checks: 1, covers: 4 },
      ],
      previous: { total: 3300, checks: 1, covers: 1 },
      bestDay: { date: '2025-03-04', total: 22000 },
    });
  });

  it('kanal ve ısı haritası', async () => {
    expect(await get(`/reports/channels?${range}`)).toEqual({
      data: [
        { channel: 'dine_in', total: 33000, checks: 2 },
        { channel: 'takeaway', total: 5500, checks: 1 },
        { channel: 'delivery', total: 0, checks: 0 },
      ],
    });
    expect(await get(`/reports/heatmap?${range}`)).toEqual({
      cells: [
        { weekday: 0, hour: 13, total: 11000, checks: 1 },
        { weekday: 0, hour: 14, total: 5500, checks: 1 },
        { weekday: 1, hour: 1, total: 22000, checks: 1 },
      ],
    });
  });

  it('prime cost ve ürünler', async () => {
    expect(await get(`/reports/prime-cost?${range}`)).toEqual({
      netRevenue: 35000,
      foodCost: 14000,
      laborCost: 7500,
      primeCost: 21500,
      foodCostBp: 4000,
      laborCostBp: 2143,
      primeCostBp: 6143,
      days: [
        { date: '2025-03-03', netRevenue: 15000, foodCost: 6000, laborCost: 7500 },
        { date: '2025-03-04', netRevenue: 20000, foodCost: 8000, laborCost: 0 },
      ],
    });
    expect(await get(`/reports/products?${range}`)).toEqual({
      data: [{ productId: product, name: 'Güveç', qty: 7, revenue: 38500, foodCost: 14000, margin: 21000 }],
      discount: 0,
    });
  });

  it('ters aralık 400, garson 403, gelişmiş rapor plan dışıysa 403', async () => {
    expect((await injectAs(app, owner, { url: '/reports/sales?from=2025-03-04&to=2025-03-03' })).statusCode).toBe(400);
    const waiter = await loginAs(app, t, 'waiter');
    expect((await injectAs(app, waiter, { url: `/reports/sales?${range}` })).statusCode).toBe(403);
    const pro = await loginAs(app, await createTestTenant({ planCode: 'pro' }));
    expect((await injectAs(app, pro, { url: `/reports/sales?${range}` })).statusCode).toBe(200);
    const res = await injectAs(app, pro, { url: `/reports/prime-cost?${range}` });
    expect(res.json().error.code).toBe('FEATURE_NOT_IN_PLAN');
  });
});

describe('CSV', () => {
  it('BOM, ayraç ve virgüllü tutar', async () => {
    const res = await injectAs(app, owner, { url: `/exports/sales.csv?${range}` });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.body.startsWith('\uFEFFİş günü;Adisyon no;')).toBe(true);
    expect(res.body).toContain('2025-03-03;1;Salon;Kapalı;2;2025-03-03 13:00;110,00;0,00;10,00;110,00\r\n');
    expect(res.body.trim().split('\r\n')).toHaveLength(4);
  });

  it('formül ve ayraç kaçışı; aralık boşsa tüm misafirler', async () => {
    const res = await injectAs(app, owner, { url: '/exports/guests.csv' });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.body).toContain("'=cmd|calc;'+905550001122;");
    expect(res.body).toContain('"a;b ""c"""');
    expect((await injectAs(app, owner, { url: '/exports/sales.csv' })).statusCode).toBe(200);
    expect((await injectAs(app, owner, { url: '/exports/sales.csv?from=2020-01-01' })).statusCode).toBe(400);
  });
});

describe('genel bakış, etkinlik, uyarı, arama', () => {
  it('role göre süzülür', async () => {
    const tenantId = t.id;
    await withTenant(tenantId, null, async (tx) => {
      for (const entityType of ['order', 'guest', 'staff', 'invoice']) {
        await tx.insert(s.auditLogs).values({ tenantId, actorType: 'system', action: `${entityType}.x`, entityType });
      }
      await tx.insert(s.ingredients).values({ tenantId, name: 'Güveç sosu', category: 'x', unit: 'kg', parLevel: 5, onHand: 1 });
      await tx.insert(s.diningTables).values({
        tenantId, sectionId: (await tx.insert(s.sections).values({ tenantId, name: 'S' }).returning())[0]!.id,
        label: 'Güveç1', seats: 4,
      });
    });
    const kitchen = await loginAs(app, t, 'kitchen');
    const manager = await loginAs(app, t, 'manager');
    const types = async (session: Session) =>
      (await get<{ data: { entityType: string }[] }>('/activity', session)).data.map((a) => a.entityType).sort();
    expect(await types(kitchen)).toEqual(['order']);
    expect(await types(manager)).toEqual(['export', 'export', 'export', 'guest', 'order', 'staff']);
    expect(await types(owner)).toContain('invoice');

    const hits = async (session: Session, q: string) =>
      (await get<{ data: { type: string }[] }>(`/search?q=${encodeURIComponent(q)}`, session)).data.map((h) => h.type);
    expect(await hits(owner, 'güveç')).toEqual(['product', 'table']);
    expect(await hits(kitchen, 'güveç')).toEqual(['product']);
    expect(await hits(owner, '%')).toEqual([]);

    const alertTypes = async (session: Session) =>
      (await get<{ data: { type: string }[] }>('/alerts', session)).data.map((a) => a.type);
    expect(await alertTypes(kitchen)).toContain('low_stock');
    expect(await alertTypes(await loginAs(app, t, 'waiter'))).not.toContain('low_stock');

    expect((await injectAs(app, kitchen, { url: '/overview' })).statusCode).toBe(403);
    const overview = await get<{ lowStock: unknown[]; occupancy: { tables: number } }>('/overview');
    expect(overview.lowStock).toHaveLength(1);
    expect(overview.occupancy.tables).toBe(1);
  });
});
