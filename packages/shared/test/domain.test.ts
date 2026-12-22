import { describe, expect, it } from 'vitest';
import {
  addBillingMonth, allocate, businessDate, businessDayRange, can, canTransitionOrder, canTransitionReservation,
  checkCreateBody, checkSlug, completedEndsAt, computeCheckTotals, computeRenewal, computeSubscription,
  deriveTableStatus, exportQuery, normalizePhone, orderStockEffect, parseTRY, reportQuery, signupBody, slugify, vatFromGross,
} from '../src';

const at = (s: string) => new Date(s);
const ist = (s: string) => new Date(`${s}+03:00`);

describe('para ve KDV', () => {
  it('KDV dahil tutardan KDV yuvarlar', () => {
    expect(vatFromGross(11000, 1000)).toBe(1000);
    expect(vatFromGross(100, 1000)).toBe(9); // 9,09
    expect(vatFromGross(105, 2000)).toBe(18); // 17,5
  });
  it('en büyük kalan yöntemi toplamı korur', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1, [1, 3])).toEqual([0, 1]);
    expect(allocate(0, [0, 0])).toEqual([0, 0]);
  });
  it('indirim oranlara dağıtılır, void kalem sayılmaz', () => {
    const t = computeCheckTotals(
      [
        { qty: 2, unitPrice: 5000, vatRateBp: 1000 },
        { qty: 1, unitPrice: 10000, vatRateBp: 2000 },
        { qty: 1, unitPrice: 999, vatRateBp: 1000, voided: true },
      ],
      3001,
    );
    expect(t.subtotal).toBe(20000);
    expect(t.total).toBe(16999);
    expect(t.byRate.reduce((a, b) => a + b.gross, 0)).toBe(t.total);
    expect(t.taxTotal).toBe(vatFromGross(8499, 1000) + vatFromGross(8500, 2000));
  });
  it('indirim ara toplamı aşamaz', () => {
    expect(computeCheckTotals([{ qty: 1, unitPrice: 100, vatRateBp: 1000 }], 500).total).toBe(0);
  });
  it('TL ayrıştırma', () => {
    expect(parseTRY('1.234,5')).toBe(123450);
    expect(parseTRY('12.50')).toBe(1250);
    expect(parseTRY('1.000')).toBe(100000);
    expect(parseTRY('abc')).toBeNull();
  });
});

describe('iş günü', () => {
  it('gece yarısından sonra bir önceki güne yazılır', () => {
    expect(businessDate(ist('2026-03-01T01:30:00'))).toBe('2026-02-28');
    expect(businessDate(ist('2026-03-01T04:59:59'))).toBe('2026-02-28');
    expect(businessDate(ist('2026-03-01T05:00:00'))).toBe('2026-03-01');
    expect(businessDate(ist('2027-01-01T00:10:00'))).toBe('2026-12-31');
  });
  it('gün aralığı UTC', () => {
    const r = businessDayRange('2026-03-01');
    expect(r.from.toISOString()).toBe('2026-03-01T02:00:00.000Z');
    expect(r.to.toISOString()).toBe('2026-03-02T02:00:00.000Z');
  });
});

describe('abonelik', () => {
  const base = { paidThrough: at('2026-03-10T00:00:00Z'), isTrial: false, cancelAtPeriodEnd: false, manualSuspendedAt: null as Date | null };
  const day = (n: number) => new Date(base.paidThrough.getTime() + n * 86_400_000);
  const st = (n: number, o: Partial<typeof base> = {}) => computeSubscription({ ...base, ...o }, day(n));

  it('ödenmiş abonelik zaman çizgisi', () => {
    expect(st(-0.5)).toMatchObject({ status: 'active', access: 'full', daysLeft: 1 });
    expect(st(0)).toMatchObject({ status: 'past_due', access: 'full', daysLeft: 7 });
    expect(st(6.9)).toMatchObject({ status: 'past_due', access: 'full' });
    expect(st(7)).toMatchObject({ status: 'read_only', access: 'read_only', daysLeft: 14 });
    expect(st(20.9)).toMatchObject({ status: 'read_only' });
    expect(st(21)).toMatchObject({ status: 'suspended', access: 'none', daysLeft: 0 });
  });
  it('deneme zaman çizgisi', () => {
    expect(st(-3, { isTrial: true })).toMatchObject({ status: 'trialing', access: 'full', daysLeft: 3 });
    expect(st(0, { isTrial: true })).toMatchObject({ status: 'read_only', access: 'read_only' });
    expect(st(13.9, { isTrial: true })).toMatchObject({ status: 'read_only' });
    expect(st(14, { isTrial: true })).toMatchObject({ status: 'suspended', access: 'none' });
  });
  it('iptal ve elle askı', () => {
    expect(st(-1, { cancelAtPeriodEnd: true })).toMatchObject({ status: 'active' });
    expect(st(29, { cancelAtPeriodEnd: true })).toMatchObject({ status: 'cancelled', access: 'read_only' });
    expect(st(30, { cancelAtPeriodEnd: true })).toMatchObject({ status: 'cancelled', access: 'none' });
    expect(st(-10, { manualSuspendedAt: at('2026-01-01T00:00:00Z') })).toMatchObject({ status: 'suspended', access: 'none' });
  });
  it('ay sonu çapa günü korunur (31 Oca → 28 Şub → 31 Mar → 30 Nis)', () => {
    const jan = ist('2026-01-31T12:00:00');
    const feb = addBillingMonth(jan, 31);
    const mar = addBillingMonth(feb, 31);
    const apr = addBillingMonth(mar, 31);
    expect([feb, mar, apr].map((d) => d.toISOString())).toEqual([
      '2026-02-28T09:00:00.000Z', '2026-03-31T09:00:00.000Z', '2026-04-30T09:00:00.000Z',
    ]);
    expect(addBillingMonth(ist('2026-12-15T12:00:00'), 15).toISOString()).toBe('2027-01-15T09:00:00.000Z');
    expect(addBillingMonth(ist('2028-01-30T12:00:00'), 30).toISOString()).toBe('2028-02-29T09:00:00.000Z');
  });
  it('yenileme: gecikmede eski dönemden, salt okunurda ödeme gününden', () => {
    const sub = { ...base, anchorDay: 10 };
    expect(computeRenewal(sub, day(3)).periodStart).toEqual(base.paidThrough);
    const late = computeRenewal(sub, day(9));
    expect(late.periodStart).toEqual(day(9));
    expect(late.anchorDay).toBe(19);
  });
});

describe('durum makineleri', () => {
  it('sipariş: ileri tek adım, geri tek adım, iptal', () => {
    const open = { checkOpen: true };
    expect(canTransitionOrder('new', 'preparing', open)).toBe(true);
    expect(canTransitionOrder('new', 'ready', open)).toBe(false);
    expect(canTransitionOrder('served', 'ready', open)).toBe(true);
    expect(canTransitionOrder('served', 'preparing', open)).toBe(false);
    expect(canTransitionOrder('served', 'cancelled', open)).toBe(false);
    expect(canTransitionOrder('ready', 'cancelled', open)).toBe(true);
    expect(canTransitionOrder('ready', 'preparing', { checkOpen: false })).toBe(false);
  });
  it('stok etkisi', () => {
    expect(orderStockEffect('new', 'preparing', { stockDeducted: false })).toBe('deduct');
    expect(orderStockEffect('preparing', 'new', { stockDeducted: true })).toBe('reverse');
    expect(orderStockEffect('ready', 'cancelled', { stockDeducted: true })).toBe('none');
    expect(orderStockEffect('ready', 'cancelled', { stockDeducted: true, restock: true })).toBe('reverse');
    expect(orderStockEffect('ready', 'preparing', { stockDeducted: true })).toBe('none');
  });
  it('rezervasyon', () => {
    expect(canTransitionReservation('pending', 'seated')).toBe(true);
    expect(canTransitionReservation('pending', 'no_show')).toBe(false);
    expect(canTransitionReservation('no_show', 'confirmed')).toBe(true);
    const start = at('2026-01-01T12:00:00Z');
    expect(completedEndsAt(start, at('2026-01-01T11:00:00Z'))).toEqual(at('2026-01-01T12:01:00Z'));
  });
  it('masa durumu önceliği', () => {
    const now = at('2026-01-01T12:00:00Z');
    const base = { openCheck: null, needsCleaning: false, nextReservationAt: null, now };
    expect(deriveTableStatus(base)).toBe('free');
    expect(deriveTableStatus({ ...base, nextReservationAt: at('2026-01-01T13:30:00Z') })).toBe('reserved');
    expect(deriveTableStatus({ ...base, nextReservationAt: at('2026-01-01T13:31:00Z') })).toBe('free');
    expect(deriveTableStatus({ ...base, needsCleaning: true })).toBe('cleaning');
    expect(deriveTableStatus({ ...base, openCheck: { billRequestedAt: null, orderCount: 0 } })).toBe('seated');
    expect(deriveTableStatus({ ...base, openCheck: { billRequestedAt: null, orderCount: 1 } })).toBe('dining');
    expect(deriveTableStatus({ ...base, openCheck: { billRequestedAt: now, orderCount: 1 } })).toBe('bill');
  });
});

describe('slug, telefon, izin, sözleşme', () => {
  it('slug', () => {
    expect(slugify('Şahin Ocakbaşı & İskele')).toBe('sahin-ocakbasi-iskele');
    expect(checkSlug('admin')).toBe('reserved');
    expect(checkSlug('a')).toBe('invalid');
    expect(checkSlug('-ab')).toBe('invalid');
    expect(checkSlug('lokanta-1')).toBeNull();
  });
  it('telefon', () => {
    expect(normalizePhone('0532 123 45 67')).toBe('+905321234567');
    expect(normalizePhone('5321234567')).toBe('+905321234567');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('123')).toBeNull();
  });
  it('izin matrisi', () => {
    expect(can('waiter', 'checks.pay')).toBe(false);
    expect(can('kitchen', 'menu.soldout')).toBe(true);
    expect(can('manager', 'billing.read')).toBe(false);
    expect(can('cashier', 'orders.void')).toBe(true);
  });
  it('istemci fiyatı sözleşmede yok; masada adisyon masa ister', () => {
    expect(checkCreateBody.safeParse({ channel: 'dine_in' }).success).toBe(false);
    expect(checkCreateBody.safeParse({ channel: 'takeaway' }).success).toBe(false);
    expect(checkCreateBody.safeParse({ channel: 'takeaway', customerName: 'Selin' }).success).toBe(true);
    expect(checkCreateBody.safeParse({ channel: 'delivery', customerName: 'Selin' }).success).toBe(false);
  });
});

describe('istek sözleşmeleri', () => {
  it('gün aralığı: ters ve 366 günden uzun aralık reddedilir', () => {
    const ok = (from: string, to: string) => reportQuery.safeParse({ from, to }).success;
    expect(ok('2026-01-01', '2026-01-01')).toBe(true);
    expect(ok('2024-01-01', '2024-12-31')).toBe(true);
    expect(ok('2026-01-02', '2026-01-01')).toBe(false);
    expect(ok('2025-01-01', '2026-01-02')).toBe(false);
    expect(exportQuery.safeParse({}).success).toBe(true);
  });
  it('kayıtta ayrılmış veya geçersiz slug reddedilir', () => {
    const slugOk = (slug: string) => signupBody.shape.slug.safeParse(slug).success;
    expect(['lezzet-duragi', 'admin', '-ab', 'api'].map(slugOk)).toEqual([true, false, false, false]);
  });
});
