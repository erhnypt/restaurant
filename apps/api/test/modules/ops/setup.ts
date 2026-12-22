/** Ops testleri için ortak kurulum: uygulama, kiracı ve API üzerinden örnek salon/menü. */
import { afterAll, beforeAll, expect } from 'vitest';
import type { App } from '../../../src/types';
import { createTestApp, createTestTenant, injectAs, loginAs, type Session, type TestTenant } from '../../helpers';

export interface World {
  app: App;
  tenant: TestTenant;
  owner: Session;
  manager: Session;
  cashier: Session;
  waiter: Session;
  kitchen: Session;
}

export function useWorld(opts: Parameters<typeof createTestTenant>[0] = {}): World {
  const world = {} as World;
  beforeAll(async () => {
    world.app = await createTestApp();
    world.tenant = await createTestTenant(opts);
    for (const role of ['owner', 'manager', 'cashier', 'waiter', 'kitchen'] as const) {
      world[role] = await loginAs(world.app, world.tenant, role);
    }
  });
  afterAll(async () => {
    await world.app.close();
  });
  return world;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export async function call(w: World, session: Session, method: Method, url: string, payload?: object) {
  const res = await injectAs(w.app, session, { method, url, payload });
  return { status: res.statusCode, body: res.body ? res.json() : null };
}

/** Başarı bekleyen çağrı; hata gövdesi iddia mesajında görünür. */
export async function ok(w: World, method: Method, url: string, payload?: object, session: Session = w.owner) {
  const res = await call(w, session, method, url, payload);
  expect(res.status, `${method} ${url} → ${JSON.stringify(res.body)}`).toBeLessThan(300);
  return res.body;
}

let tableNo = 0;

export async function makeTable(w: World) {
  const sections = await ok(w, 'GET', '/sections');
  const section = sections.data[0] ?? (await ok(w, 'POST', '/sections', { name: 'Salon' }));
  return ok(w, 'POST', '/tables', { sectionId: section.id, label: `M${++tableNo}`, seats: 4 });
}

/** 100 TL ürün; reçetesi 0,2 kg malzeme (stok 10 kg, 50 TL/kg). */
export async function makeProduct(w: World, price = 10_000) {
  const category = await ok(w, 'POST', '/menu/categories', { name: 'Ana Yemek' });
  const ingredient = await ok(w, 'POST', '/inventory/ingredients', {
    name: 'Kıyma', category: 'Et', unit: 'kg', unitCost: 5000, onHand: 10, parLevel: 2,
  });
  const product = await ok(w, 'POST', '/menu/products', { categoryId: category.id, name: 'Köfte', price, station: 'grill' });
  await ok(w, 'PUT', `/menu/products/${product.id}/recipe`, { items: [{ ingredientId: ingredient.id, qty: 0.2 }] });
  return { category, ingredient, product };
}

export async function onHand(w: World, ingredientId: string): Promise<number> {
  const list = await ok(w, 'GET', '/inventory/ingredients?includeInactive=true');
  return list.data.find((i: { id: string }) => i.id === ingredientId).onHand;
}
