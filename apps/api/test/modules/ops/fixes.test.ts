import { describe, expect, it } from 'vitest';
import { ownerQuery } from '../../helpers';
import { call, makeProduct, makeTable, ok, onHand, useWorld } from './setup';

const w = useWorld();

async function seated(items: (productId: string) => object[]) {
  const stock = await makeProduct(w);
  const table = await makeTable(w);
  const check = await ok(w, 'POST', '/checks', { tableId: table.id });
  const after = await ok(w, 'POST', `/checks/${check.id}/orders`, { items: items(stock.product.id) });
  return { ...stock, check, order: after.orders[0] };
}
const advance = (orderId: string, to: string) => ok(w, 'POST', `/orders/${orderId}/status`, { to });

describe('senaryo testlerinde bulunan hataların düzeltmeleri', () => {
  it('başlamış fişin son kalemi çıkınca fiş iptal olur ve adisyon iptal edilebilir', async () => {
    const { check, order } = await seated((productId) => [{ productId, qty: 1 }]);
    await advance(order.id, 'preparing');
    const removed = await ok(w, 'DELETE', `/orders/${order.id}/items/${order.items[0].id}`);
    expect(removed.status).toBe('cancelled');
    await ok(w, 'POST', `/checks/${check.id}/void`, { reason: 'boş' });
  });

  it('servis edilmiş kalemin malzemesi stoğa geri verilemez', async () => {
    const { ingredient, order } = await seated((productId) => [{ productId, qty: 1 }, { productId, qty: 1 }]);
    for (const to of ['preparing', 'ready', 'served']) await advance(order.id, to);
    const res = await call(w, w.owner, 'DELETE', `/orders/${order.id}/items/${order.items[0].id}?restock=true`);
    expect(res.status).toBe(409);
    expect(await onHand(w, ingredient.id)).toBe(9.6);
  });

  it('eldeki stoktan fazla fire reddedilir', async () => {
    const { ingredient } = await makeProduct(w);
    const res = await call(w, w.kitchen, 'POST', '/inventory/movements', { ingredientId: ingredient.id, type: 'waste', qty: 11 });
    expect(res.status).toBe(400);
    expect(await onHand(w, ingredient.id)).toBe(10);
  });

  it('geçmiş saate rezervasyon açılamaz ve taşınamaz', async () => {
    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const body = { guestName: 'Deniz', partySize: 2, startsAt: yesterday };
    expect((await call(w, w.waiter, 'POST', '/reservations', body)).status).toBe(400);
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const r = await ok(w, 'POST', '/reservations', { ...body, startsAt: future });
    expect((await call(w, w.waiter, 'PATCH', `/reservations/${r.id}`, { startsAt: yesterday })).status).toBe(400);
  });

  it('vardiya ücreti zamdan etkilenmez; başlamamış vardiyalar yeni ücreti alır', async () => {
    const staff = await ok(w, 'POST', '/staff', { name: 'Ahmet', department: 'service', hourlyWage: 15_000 });
    const shift = (days: number) => {
      const start = Date.now() + days * 86_400_000;
      return ok(w, 'POST', '/shifts', {
        staffId: staff.id, startsAt: new Date(start).toISOString(), endsAt: new Date(start + 3_600_000).toISOString(),
      });
    };
    const [past, future] = [await shift(-2), await shift(2)];
    await ok(w, 'PATCH', `/staff/${staff.id}`, { hourlyWage: 30_000 });
    const wage = async (id: string) =>
      Number((await ownerQuery<{ hourly_wage: string }>('select hourly_wage from shifts where id = $1', [id]))[0]!.hourly_wage);
    expect([await wage(past.id), await wage(future.id)]).toEqual([15_000, 30_000]);
  });
});
