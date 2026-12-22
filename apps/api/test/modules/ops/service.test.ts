import { beforeAll, describe, expect, it } from 'vitest';
import { call, makeProduct, makeTable, ok, onHand, useWorld } from './setup';

const w = useWorld();
let menu: Awaited<ReturnType<typeof makeProduct>>;
beforeAll(async () => {
  menu = await makeProduct(w);
});

const items = (qty = 1) => [{ productId: menu.product.id, qty }];
const seat = async () => {
  const table = await makeTable(w);
  return { table, check: await ok(w, 'POST', '/checks', { tableId: table.id, partySize: 2 }, w.waiter) };
};
const floorTable = async (id: string) =>
  (await ok(w, 'GET', '/floor')).tables.find((t: { id: string }) => t.id === id);
const status = (orderId: string, to: string, extra: object = {}, session = w.owner) =>
  call(w, session, 'POST', `/orders/${orderId}/status`, { to, ...extra });

describe('servis akışı', () => {
  it('oturt → 2 fiş → stok düş/geri → servis → parçalı ödeme → kapanış → temizlik', async () => {
    const { table, check } = await seat();
    expect((await floorTable(table.id)).status).toBe('seated');

    await ok(w, 'POST', `/checks/${check.id}/orders`, { items: items(2) }, w.waiter);
    const two = await ok(w, 'POST', `/checks/${check.id}/orders`, { items: items(1) }, w.waiter);
    expect(two).toMatchObject({ total: 30_000, subtotal: 30_000, taxTotal: 2727 });
    const [a, b] = two.orders;
    expect((await floorTable(table.id)).status).toBe('dining');
    const board = await ok(w, 'GET', '/orders/board?station=grill', undefined, w.kitchen);
    expect(board.data.map((o: { id: string }) => o.id)).toContain(a.id);

    expect(await onHand(w, menu.ingredient.id)).toBe(10);
    expect((await status(a.id, 'preparing', {}, w.kitchen)).status).toBe(200);
    expect(await onHand(w, menu.ingredient.id)).toBe(9.6);
    expect((await status(a.id, 'new')).body.startedAt).toBeNull();
    expect(await onHand(w, menu.ingredient.id)).toBe(10);
    expect((await status(a.id, 'ready')).body.error.code).toBe('INVALID_TRANSITION');

    for (const order of [a, b]) {
      for (const to of ['preparing', 'ready']) expect((await status(order.id, to)).status).toBe(200);
    }
    expect((await floorTable(table.id)).check.readyCount).toBe(2);
    expect((await status(a.id, 'served')).status).toBe(200);

    await ok(w, 'POST', `/checks/${check.id}/request-bill`, undefined, w.waiter);
    expect((await floorTable(table.id)).status).toBe('bill');
    const partial = await ok(w, 'POST', `/checks/${check.id}/payments`, { method: 'cash', amount: 10_000 }, w.cashier);
    expect(partial).toMatchObject({ status: 'open', paidTotal: 10_000 });
    const over = await call(w, w.cashier, 'POST', `/checks/${check.id}/payments`, { method: 'card', amount: 20_001 });
    expect(over.body.error.code).toBe('OVERPAYMENT');
    const paid = await ok(w, 'POST', `/checks/${check.id}/payments`, { method: 'card', amount: 20_000 }, w.cashier);
    expect(paid.status).toBe('open'); // ikinci fiş henüz serviste değil

    expect((await status(b.id, 'served')).status).toBe(200);
    expect(await ok(w, 'GET', `/checks/${check.id}`)).toMatchObject({ status: 'closed', paidTotal: 30_000 });
    expect((await status(b.id, 'ready')).body.error.code).toBe('INVALID_TRANSITION');
    expect((await floorTable(table.id)).status).toBe('cleaning');
    await ok(w, 'POST', `/tables/${table.id}/clean`, undefined, w.waiter);
    expect((await floorTable(table.id)).status).toBe('free');
  });

  it('aynı masaya eşzamanlı iki oturtmadan biri 409', async () => {
    const table = await makeTable(w);
    const results = await Promise.all([
      call(w, w.waiter, 'POST', '/checks', { tableId: table.id }),
      call(w, w.cashier, 'POST', '/checks', { tableId: table.id }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('TABLE_OCCUPIED');
  });

  it('istemcinin fiyatı yok sayılır; tükendi ürün reddedilir', async () => {
    const { check } = await seat();
    const cheap = await ok(w, 'POST', `/checks/${check.id}/orders`, {
      items: [{ productId: menu.product.id, qty: 1, unitPrice: 1, vatRateBp: 0 }],
    });
    expect(cheap.orders[0].items[0]).toMatchObject({ unitPrice: 10_000, vatRateBp: 1000 });

    await ok(w, 'POST', `/menu/products/${menu.product.id}/sold-out`, { soldOut: true }, w.kitchen);
    const res = await call(w, w.waiter, 'POST', `/checks/${check.id}/orders`, { items: items() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PRODUCT_SOLD_OUT');
    await ok(w, 'POST', `/menu/products/${menu.product.id}/sold-out`, { soldOut: false });
  });

  it('iptal: restock istenirse stok döner, istenmezse dönmez', async () => {
    const { check } = await seat();
    const before = await onHand(w, menu.ingredient.id);
    for (const restock of [false, true]) {
      const { orders } = await ok(w, 'POST', `/checks/${check.id}/orders`, { items: items() });
      const order = orders.at(-1);
      await status(order.id, 'preparing');
      expect((await status(order.id, 'cancelled', {}, w.waiter)).status).toBe(403);
      expect((await status(order.id, 'cancelled', { restock })).status).toBe(200);
    }
    expect(await onHand(w, menu.ingredient.id)).toBeCloseTo(before - 0.2, 3);
    const voided = await ok(w, 'POST', `/checks/${check.id}/void`, { reason: 'vazgeçti' });
    expect(voided).toMatchObject({ status: 'void', total: 0 });
  });

  it('kalem: new iken silinir; sonrasında void (orders.void) ve geri alma void payını iade etmez', async () => {
    const { check } = await seat();
    const before = await onHand(w, menu.ingredient.id);
    const { orders } = await ok(w, 'POST', `/checks/${check.id}/orders`, { items: items() });
    const id = orders[0].id;
    const added = await ok(w, 'POST', `/orders/${id}/items`, { items: [...items(2), ...items(1)] }, w.waiter);
    expect(added.items).toHaveLength(3);
    const trimmed = await ok(w, 'DELETE', `/orders/${id}/items/${added.items[2].id}`, undefined, w.waiter);
    expect(trimmed.items).toHaveLength(2);

    await status(id, 'preparing');
    const locked = await call(w, w.owner, 'POST', `/orders/${id}/items`, { items: items() });
    expect(locked.body.error.code).toBe('ORDER_NOT_EDITABLE');
    const url = `/orders/${id}/items/${added.items[0].id}`;
    expect((await call(w, w.waiter, 'DELETE', url)).status).toBe(403);
    const voided = await ok(w, 'DELETE', `${url}?reason=yanlis`);
    expect(voided.items[0].voidedAt).not.toBeNull();
    expect(await onHand(w, menu.ingredient.id)).toBeCloseTo(before - 0.6, 3);
    await status(id, 'new');
    // void edilen 1 adet tüketildi, kalan 2 adet geri döndü
    expect(await onHand(w, menu.ingredient.id)).toBeCloseTo(before - 0.2, 3);
    expect((await ok(w, 'GET', `/checks/${check.id}`)).total).toBe(20_000);
  });

  it('indirim, ödeme iptali, taşıma ve idempotency', async () => {
    const { table, check } = await seat();
    await ok(w, 'POST', `/checks/${check.id}/orders`, { items: items() });
    expect((await call(w, w.cashier, 'POST', `/checks/${check.id}/discount`, { amount: 100 })).status).toBe(403);
    expect((await ok(w, 'POST', `/checks/${check.id}/discount`, { amount: 1000, reason: 'ikram' })).total).toBe(9000);
    const paid = await ok(w, 'POST', `/checks/${check.id}/payments`, { method: 'cash', amount: 500 });
    const tooLow = await call(w, w.owner, 'POST', `/checks/${check.id}/discount`, { amount: 9900 });
    expect(tooLow.status).toBe(409);
    const unpaid = await ok(w, 'DELETE', `/checks/${check.id}/payments/${paid.payments[0].id}`);
    expect(unpaid.paidTotal).toBe(0);

    const other = await makeTable(w);
    expect((await ok(w, 'POST', `/checks/${check.id}/move`, { tableId: other.id })).tableId).toBe(other.id);
    // Servis yapılmadan taşınan masa temizlik istemez.
    expect((await floorTable(table.id)).status).toBe('free');

    const key = crypto.randomUUID();
    const send = () =>
      w.app.inject({
        method: 'POST',
        url: `/api/v1/checks/${check.id}/payments`,
        headers: { host: w.tenant.host, authorization: `Bearer ${w.owner.accessToken}`, 'idempotency-key': key },
        payload: { method: 'cash', amount: 100 },
      });
    await send();
    expect((await send()).json().paidTotal).toBe(100);
  });

  it('listeler sayfalanır; bozuk imleç 400', async () => {
    const first = await ok(w, 'GET', '/checks?limit=2');
    expect(first.data).toHaveLength(2);
    const next = await ok(w, 'GET', `/checks?limit=2&cursor=${first.nextCursor}`);
    expect(next.data[0].id).not.toBe(first.data[1].id);
    expect((await ok(w, 'GET', '/orders?limit=1')).nextCursor).toBeDefined();
    const bad = Buffer.from(JSON.stringify(['x', 'y'])).toString('base64url');
    expect((await call(w, w.owner, 'GET', `/orders?cursor=${bad}`)).status).toBe(400);
  });

  it('izinler: mutfak adisyon açamaz, garson ödeme alamaz ve salonu düzenleyemez', async () => {
    const { check } = await seat();
    expect((await call(w, w.kitchen, 'POST', '/checks', { channel: 'takeaway' })).status).toBe(403);
    expect((await call(w, w.waiter, 'POST', `/checks/${check.id}/payments`, { method: 'cash', amount: 1 })).status).toBe(403);
    expect((await call(w, w.waiter, 'POST', '/sections', { name: 'x' })).status).toBe(403);
  });
});
