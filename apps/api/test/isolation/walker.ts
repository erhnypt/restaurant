/**
 * Test 6: kayıtlı tüm kiracı `:param` rotalarını A oturumuyla B'nin kimlikleriyle gezer.
 * Yeni rota kendiliğinden kapsanır; tanınmayan kaynak testi düşürür.
 */
import type { App, RouteRecord } from '../../src/types';
import type { Fixtures } from '../helpers/fixtures';
import { injectAs, type Session } from '../helpers';
import { sample } from '../helpers/sample';

type Key = keyof Fixtures;

const RESOURCES: [RegExp, Record<string, Key>][] = [
  [/^\/sections\/:/, { id: 'section' }],
  [/^\/tables\/:/, { id: 'table' }],
  [/^\/waitlist\/:/, { id: 'waitlist' }],
  [/^\/checks\/:/, { id: 'check', paymentId: 'payment' }],
  [/^\/orders\/:/, { id: 'order', itemId: 'orderItem' }],
  [/^\/reservations\/:/, { id: 'reservation' }],
  [/^\/guests\/:/, { id: 'guest' }],
  [/^\/menu\/categories\/:/, { id: 'category' }],
  [/^\/menu\/products\/:/, { id: 'product' }],
  [/^\/inventory\/ingredients\/:/, { id: 'ingredient' }],
  [/^(\/inventory)?\/suppliers\/:/, { id: 'supplier' }],
  [/^\/purchase-orders\/:/, { id: 'purchaseOrder' }],
  [/^\/staff\/:/, { id: 'staff' }],
  [/^\/shifts\/:/, { id: 'shift' }],
  [/^\/users\/:/, { id: 'user' }],
  [/^\/subscription\/invoices\/:/, { id: 'invoice' }],
];

export const scopedRoutes = (routes: RouteRecord[]) =>
  routes.filter((r) => r.url.includes('/:') && !r.config.platform && !r.config.public && r.config.tenant !== false);

export interface Leak {
  route: string;
  problem: string;
}

export async function walkForLeaks(app: App, sessionOfA: Session, b: Fixtures): Promise<Leak[]> {
  const leaks: Leak[] = [];
  for (const route of scopedRoutes(app.routeRegistry)) {
    const name = `${route.method} ${route.url}`;
    const path = route.url.replace(/^\/api\/v1/, '');
    const resource = RESOURCES.find(([re]) => re.test(path))?.[1];
    let missing: string | null = null;
    const url = path.replace(/:(\w+)/g, (_, param: string) => {
      const key = resource?.[param];
      if (!key) missing = param;
      return key ? b[key] : '';
    });
    if (missing) {
      leaks.push({ route: name, problem: `walker.ts RESOURCES içinde ':${missing}' tanımı yok` });
      continue;
    }
    const query = route.schema.querystring ? (sample(route.schema.querystring) as Record<string, string>) : undefined;
    const res = await injectAs(app, sessionOfA, {
      method: route.method as 'GET',
      url,
      query,
      payload: route.schema.body ? (sample(route.schema.body) as object) : undefined,
    });
    if (res.statusCode !== 404) leaks.push({ route: name, problem: `404 yerine ${res.statusCode}: ${res.body.slice(0, 300)}` });
  }
  return leaks;
}
