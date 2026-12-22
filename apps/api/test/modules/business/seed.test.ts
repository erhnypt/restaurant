import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO_PASSWORD, seed } from '../../../src/cli/seed';
import type { App } from '../../../src/types';
import { createTestApp, ensurePools, ownerQuery } from '../../helpers';

let app: App;
beforeAll(async () => {
  app = await createTestApp();
  ensurePools();
});
afterAll(() => app.close());

const count = async (sql: string) => Number((await ownerQuery<{ n: string }>(sql))[0]!.n);
// Aynı test veritabanını başka dosyalar da kullanır: yalnızca demo işletmesi.
const DEMO = `(select id from tenants where slug = 'demo')`;

describe('seed', () => {
  it('iki kez çalışır, veri tutarlıdır ve demo ekranları yanıt verir', async () => {
    await seed();
    await seed();
    expect(await count(`select count(*) n from tenants where slug in ('demo','ikinci')`)).toBe(2);
    expect(await count(`select count(distinct business_date) n from checks where tenant_id = ${DEMO}`)).toBeGreaterThanOrEqual(90);
    // Eldeki miktar = hareket toplamı.
    expect(await count(`select count(*) n from ingredients i where i.tenant_id = ${DEMO} and i.on_hand <>
      (select coalesce(sum(qty_delta), 0) from stock_movements m where m.ingredient_id = i.id)`)).toBe(0);
    // Kapalı adisyonda ödenen = toplam; toplam = kalemler - indirim.
    expect(await count(`select count(*) n from checks c where c.tenant_id = ${DEMO} and status = 'closed' and (paid_total <> total
      or total <> (select coalesce(sum(p.amount), 0) from payments p where p.tenant_id = c.tenant_id and p.check_id = c.id)
      or subtotal <> (select sum(qty * unit_price) from order_items i join orders o on o.tenant_id = i.tenant_id and o.id = i.order_id where o.tenant_id = c.tenant_id and o.check_id = c.id and i.tenant_id = c.tenant_id))`)).toBe(0);

    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      headers: { host: 'demo.localhost', 'x-client': 'android' },
      payload: { email: 'sahip@demo.test', password: DEMO_PASSWORD },
    });
    expect(login.statusCode, login.body).toBe(200);
    const get = async (url: string) => {
      const res = await app.inject({
        url: `/api/v1${url}`,
        headers: { host: 'demo.localhost', authorization: `Bearer ${login.json().accessToken}` },
      });
      expect(res.statusCode, `${url} ${res.body.slice(0, 300)}`).toBe(200);
      return res;
    };
    const overview = (await get('/overview')).json();
    expect(overview.revenue).toBeGreaterThan(0);
    expect(overview.lowStock.length).toBeGreaterThan(0);
    const today = overview.businessDate as string;
    const from = new Date(Date.parse(today) - 89 * 86_400_000).toISOString().slice(0, 10);
    for (const name of ['sales', 'channels', 'heatmap', 'prime-cost', 'products']) await get(`/reports/${name}?from=${from}&to=${today}`);
    for (const url of ['/activity', '/alerts', '/search?q=le', '/staff', `/shifts?from=${today}&to=${today}`, '/users', '/settings', '/subscription', '/subscription/invoices']) {
      await get(url);
    }
    const prime = (await get(`/reports/prime-cost?from=${from}&to=${today}`)).json();
    console.log('demo 90 gün:', { net: prime.netRevenue / 100, foodPct: prime.foodCostBp / 100, laborPct: prime.laborCostBp / 100 });
  }, 120_000);

  it('üretimde reddedilir', async () => {
    const env = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    await expect(seed()).rejects.toThrow('üretimde');
    process.env.NODE_ENV = env;
  });
});
