import { describe, expect, it } from 'vitest';
import { createTestTenant, loginAs } from '../../helpers';
import { call, makeProduct, makeTable, ok, onHand, useWorld } from './setup';

const w = useWorld();

describe('stok, menü, plan sınırı', () => {
  it('teslim almada ağırlıklı ortalama; eldeki ≤0 ise yeni maliyet', async () => {
    const supplier = await ok(w, 'POST', '/inventory/suppliers', { name: 'Hal' });
    const ing = await ok(w, 'POST', '/inventory/ingredients', {
      name: 'Domates', category: 'Sebze', unit: 'kg', unitCost: 1000, onHand: 10,
    });
    const po = await ok(w, 'POST', '/purchase-orders', {
      supplierId: supplier.id, items: [{ ingredientId: ing.id, qty: 30, unitCost: 2000 }],
    });
    expect(po).toMatchObject({ number: 1, total: 60_000, status: 'draft' });
    await ok(w, 'POST', `/purchase-orders/${po.id}/order`);
    expect((await call(w, w.owner, 'PATCH', `/purchase-orders/${po.id}`, { items: po.items })).status).toBe(409);
    await ok(w, 'POST', `/purchase-orders/${po.id}/receive`);
    const list = await ok(w, 'GET', '/inventory/ingredients');
    expect(list.data[0]).toMatchObject({ onHand: 40, unitCost: 1750, value: 70_000 });
    expect((await call(w, w.owner, 'POST', `/purchase-orders/${po.id}/receive`)).body.error.code).toBe('INVALID_TRANSITION');

    await ok(w, 'POST', '/inventory/movements', { ingredientId: ing.id, type: 'count', qty: 0 }, w.kitchen);
    await ok(w, 'POST', '/inventory/movements', { ingredientId: ing.id, type: 'purchase', qty: 5, unitCost: 3000 });
    expect((await ok(w, 'GET', '/inventory/ingredients')).data[0]).toMatchObject({ onHand: 5, unitCost: 3000 });
    const movements = await ok(w, 'GET', `/inventory/movements?ingredientId=${ing.id}&limit=2`);
    expect(movements.data[0]).toMatchObject({ type: 'purchase', qtyDelta: 5 });
    expect(movements.nextCursor).toBeDefined();
  });

  it('sayım mutfakta serbest; satın alma ve maliyet inventory.write ister', async () => {
    const { ingredient } = await makeProduct(w);
    await ok(w, 'POST', '/inventory/movements', { ingredientId: ingredient.id, type: 'waste', qty: 1 }, w.kitchen);
    expect(await onHand(w, ingredient.id)).toBe(9);
    for (const body of [
      { type: 'purchase', qty: 1 },
      { type: 'count', qty: 1, unitCost: 1 },
    ]) {
      const res = await call(w, w.kitchen, 'POST', '/inventory/movements', { ingredientId: ingredient.id, ...body });
      expect(res.status).toBe(403);
    }
    await ok(w, 'DELETE', `/inventory/ingredients/${ingredient.id}`);
    expect(await onHand(w, ingredient.id)).toBe(9);
  });

  it('mutfak alış maliyetlerini hiçbir stok ucunda görmez', async () => {
    const { ingredient } = await makeProduct(w);
    const supplier = await ok(w, 'POST', '/inventory/suppliers', { name: 'Toptancı' });
    await ok(w, 'POST', '/purchase-orders', { supplierId: supplier.id, items: [{ ingredientId: ingredient.id, qty: 2, unitCost: 4321 }] });
    const counted = await ok(w, 'POST', '/inventory/movements', { ingredientId: ingredient.id, type: 'count', qty: 3 }, w.kitchen);
    for (const body of [
      counted,
      await ok(w, 'GET', '/inventory/ingredients', undefined, w.kitchen),
      await ok(w, 'GET', '/inventory/movements', undefined, w.kitchen),
      await ok(w, 'GET', '/purchase-orders', undefined, w.kitchen),
    ]) {
      expect(JSON.stringify(body)).not.toMatch(/"(unitCost|value|total)"/);
    }
    expect(JSON.stringify(await ok(w, 'GET', '/purchase-orders'))).toContain('"unitCost":4321');
  });

  it('bozuk imleç 500 değil doğrulama hatası', async () => {
    const cursor = Buffer.from(JSON.stringify(['dün', 'x'])).toString('base64url');
    for (const url of ['/activity', '/subscription/invoices', '/checks', '/inventory/movements']) {
      const res = await call(w, w.owner, 'GET', `${url}?cursor=${cursor}`);
      expect(res.body.error.code, url).toBe('VALIDATION_ERROR');
    }
  });

  it('maliyet yalnızca menu.write; satılmış ürün pasifleşir; mühendislik', async () => {
    const { product, category } = await makeProduct(w);
    const detail = await ok(w, 'GET', `/menu/products/${product.id}`);
    expect(detail).toMatchObject({ foodCost: 1000, marginBp: 8900 });
    const seen = await ok(w, 'GET', `/menu/products/${product.id}`, undefined, w.waiter);
    expect(seen.foodCost).toBeUndefined();
    expect(seen.recipe[0].unitCost).toBeUndefined();
    expect((await call(w, w.waiter, 'PATCH', `/menu/products/${product.id}`, { price: 1 })).status).toBe(403);

    const table = await makeTable(w);
    const check = await ok(w, 'POST', '/checks', { tableId: table.id });
    await ok(w, 'POST', `/checks/${check.id}/orders`, { items: [{ productId: product.id, qty: 3 }] });
    const engineering = await ok(w, 'GET', '/menu/engineering');
    const line = engineering.data.find((x: { productId: string }) => x.productId === product.id);
    expect(line).toMatchObject({ qtySold: 3, revenue: 30_000, class: 'star' });

    expect((await call(w, w.owner, 'DELETE', `/menu/categories/${category.id}`)).status).toBe(409);
    await ok(w, 'DELETE', `/menu/products/${product.id}`);
    expect((await ok(w, 'GET', `/menu/products/${product.id}`)).isActive).toBe(false);
    const gone = await call(w, w.owner, 'POST', `/checks/${check.id}/orders`, { items: [{ productId: product.id, qty: 1 }] });
    expect(gone.body.error.code).toBe('INVALID_REFERENCE');
  });

  it('masa plan sınırı 403 ve stok özelliği olmayan planda yazma kapalı, okuma açık', async () => {
    const tenant = await createTestTenant({ planCode: 'starter' });
    const owner = await loginAs(w.app, tenant, 'owner');
    const section = (await call(w, owner, 'POST', '/sections', { name: 'S' })).body;
    for (let i = 1; i <= 15; i++) {
      expect((await call(w, owner, 'POST', '/tables', { sectionId: section.id, label: `${i}`, seats: 2 })).status).toBe(201);
    }
    const over = await call(w, owner, 'POST', '/tables', { sectionId: section.id, label: '16', seats: 2 });
    expect(over.body.error.code).toBe('PLAN_LIMIT_REACHED');
    expect((await call(w, owner, 'GET', '/inventory/ingredients')).status).toBe(200);
    const res = await call(w, owner, 'POST', '/inventory/suppliers', { name: 'x' });
    expect(res.body.error.code).toBe('FEATURE_NOT_IN_PLAN');
  });
});
