import { describe, expect, it } from 'vitest';
import { call, makeProduct, makeTable, ok, useWorld } from './setup';

const w = useWorld();
const PHONE = '0532 700 00 01';

describe('müşteri satışı ve sadakat puanı', () => {
  it('telefon eşleşen satış misafire işlenir; puan kazanılır, kullanılır, raporda görünür', async () => {
    const { product } = await makeProduct(w); // 100 TL
    const guest = await ok(w, 'POST', '/guests', { name: 'Selin', phone: PHONE });

    const sell = async (body: object, qty: number) => {
      const check = await ok(w, 'POST', '/checks', body);
      const after = await ok(w, 'POST', `/checks/${check.id}/orders`, { items: [{ productId: product.id, qty }] });
      return { check, order: after.orders[0] };
    };
    const finish = async (checkId: string, orderId: string) => {
      for (const to of ['preparing', 'ready', 'served']) await ok(w, 'POST', `/orders/${orderId}/status`, { to });
      const { total, paidTotal, status } = await ok(w, 'GET', `/checks/${checkId}`);
      if (status === 'open') await ok(w, 'POST', `/checks/${checkId}/payments`, { method: 'cash', amount: total - paidTotal });
      return ok(w, 'GET', `/checks/${checkId}`);
    };

    // 400 TL → 20 puan
    const first = await sell({ channel: 'takeaway', customerName: 'Selin', customerPhone: PHONE }, 4);
    expect(first.check.guestId).toBe(guest.id);
    expect((await finish(first.check.id, first.order.id)).pointsEarned).toBe(20);
    expect((await ok(w, 'GET', `/guests/${guest.id}`)).points).toBe(20);

    const table = await makeTable(w);
    const second = await sell({ tableId: table.id }, 2);
    const points = (n: number) => call(w, w.cashier, 'PUT', `/checks/${second.check.id}/points`, { points: n });
    expect((await points(5)).status).toBe(409); // müşteri seçilmeden
    await ok(w, 'PATCH', `/checks/${second.check.id}`, { guestId: guest.id });
    expect((await points(21)).status).toBe(400); // bakiyeden fazla
    expect((await call(w, w.waiter, 'PUT', `/checks/${second.check.id}/points`, { points: 5 })).status).toBe(403);
    const used = (await points(20)).body;
    expect(used).toMatchObject({ pointsRedeemed: 20, pointsDiscount: 2000, total: 18_000 });
    expect((await ok(w, 'GET', `/guests/${guest.id}`)).points).toBe(0);

    // 180 TL → 9 puan
    expect((await finish(second.check.id, second.order.id)).pointsEarned).toBe(9);
    const detail = await ok(w, 'GET', `/guests/${guest.id}`);
    expect(detail).toMatchObject({ points: 9, visits: 2, totalSpent: 58_000 });
    expect(detail.checks[0].items).toEqual([{ productId: product.id, name: 'Köfte', qty: 2 }]);

    const [from, to] = [detail.checks[1].businessDate, detail.checks[0].businessDate];
    const report = await ok(w, 'GET', `/reports/customers?from=${from}&to=${to}`);
    expect(report.data).toEqual([
      expect.objectContaining({ guestId: guest.id, visits: 2, total: 58_000, points: 9, topProducts: [{ name: 'Köfte', qty: 6 }] }),
    ]);
    expect(report).toMatchObject({ linkedTotal: 58_000, unlinkedTotal: 0 });
  });

  it('iptal edilen adisyonun puanı geri döner', async () => {
    const guest = (await ok(w, 'GET', '/guests?q=Selin')).data[0];
    const { product } = await makeProduct(w);
    const check = await ok(w, 'POST', '/checks', { tableId: (await makeTable(w)).id, guestId: guest.id });
    const after = await ok(w, 'POST', `/checks/${check.id}/orders`, { items: [{ productId: product.id, qty: 1 }] });
    await ok(w, 'PUT', `/checks/${check.id}/points`, { points: 5 });
    await ok(w, 'POST', `/orders/${after.orders[0].id}/status`, { to: 'cancelled', reason: 'vazgeçti' });
    await ok(w, 'POST', `/checks/${check.id}/void`, { reason: 'vazgeçti' });
    expect((await ok(w, 'GET', `/guests/${guest.id}`)).points).toBe(9);
  });
});
