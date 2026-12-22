/**
 * P6: menü + reçete, tükendi, sayım, satın alma → teslim al, vardiya çakışması, raporlar + CSV, yükseltme ekranları.
 * Kendi işletmesini kaydeder; seed yalnızca plan tanımları için gerekir (migration yeterli). `psql` gerekir (plan değiştirmek için).
 * Not: kayıt ucu IP başına 5/saat sınırlıdır.
 */
import { execFileSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';

const PORT = process.env.WEB_PORT ?? '5173';
const run = Math.random().toString(36).slice(2, 8);
const slug = `p6-${run}`;
const owner = { email: `sahip-${run}@ornek.test`, password: 'e2e-sahip-parola-1' };
const at = (path = '/', sub: string | null = slug) => `http://${sub ? `${sub}.` : ''}localhost:${PORT}${path}`;
const OWNER_DB = process.env.DATABASE_URL_OWNER ?? 'postgres://sofra_owner:sofra_owner@127.0.0.1:5432/sofra';
const sql = (query: string) => execFileSync('psql', [OWNER_DB, '-v', 'ON_ERROR_STOP=1', '-qtAc', query], { encoding: 'utf8' }).trim();

function setPlan(code: string) {
  const id = sql(`select id from tenants where slug = '${slug}'`);
  sql(`update subscriptions set plan_id = (select id from plans where code = '${code}') where tenant_id = '${id}';
       select pg_notify('sofra_events', json_build_object('tenantId', '${id}', 'topic', 'subscription')::text)`);
}

const consoleErrors: string[] = [];
let page: Page;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', acceptDownloads: true });
  page = await context.newPage();
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    // Beklenen 4xx: oturumsuz /me (401) ve vardiya çakışması (409).
    if (m.type() === 'error' && !/status of 4(01|09)/.test(m.text())) consoleErrors.push(m.text());
  });
  await page.goto(at('/', null));
  const status = await page.evaluate(async (body) => (await fetch('/api/v1/public/signup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).status, {
    businessName: 'P6 Lokantası', slug, name: 'Deneme Sahibi', email: owner.email, phone: '05321234567', password: owner.password, acceptTerms: true,
  });
  expect(status).toBe(201);
  await page.goto(at('/giris'));
  await page.getByLabel('E-posta').fill(owner.email);
  await page.getByLabel('Şifre').fill(owner.password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Genel Bakış' })).toBeVisible();
});
test.afterEach(() => {
  expect(consoleErrors.splice(0), 'konsol hataları').toEqual([]);
});
test.afterAll(async () => {
  await page.context().close();
});

const dialog = (name: string | RegExp) => page.getByRole('dialog', { name });
const onHand = () => page.getByTestId('onhand-Domates').filter({ visible: true });

test('malzeme ve tedarikçi ekle', async () => {
  await page.goto(at('/stok'));
  await expect(page.getByRole('heading', { name: 'Henüz malzeme yok' })).toBeVisible();
  await page.getByRole('tab', { name: 'Tedarikçiler' }).click();
  await page.getByRole('button', { name: 'Yeni tedarikçi' }).first().click();
  await page.getByLabel('Firma adı').fill('Bostan Hali');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(page.getByRole('cell', { name: 'Bostan Hali' })).toBeVisible();

  await page.getByRole('tab', { name: 'Malzemeler' }).click();
  await page.getByRole('button', { name: 'Yeni malzeme' }).click();
  await page.getByLabel('Malzeme adı').fill('Domates');
  await page.getByLabel('Kategori', { exact: true }).last().fill('Sebze');
  await page.getByLabel('Par seviyesi').fill('5');
  await page.getByLabel('Açılış stoğu').fill('10');
  await page.getByLabel('Birim maliyet').fill('40');
  await page.getByLabel('Tedarikçi', { exact: false }).selectOption({ label: 'Bostan Hali' });
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(onHand()).toHaveText('10 kg');
});

test('ürün + reçete → marj görünür; tükendi işaretle', async () => {
  await page.goto(at('/menu'));
  await page.getByRole('button', { name: 'Kategori ekle' }).click();
  await page.getByLabel('Yeni kategori').fill('Salatalar');
  await page.getByRole('button', { name: 'Ekle', exact: true }).click();
  await expect(page.getByLabel('Salatalar kategorisinin adı')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Yeni ürün' }).click();
  await page.getByLabel('Ürün adı').fill('Domates salatası');
  await page.getByLabel('Satış fiyatı (KDV dahil)').fill('110');
  await page.getByRole('button', { name: 'Malzeme ekle' }).click();
  await page.getByLabel('1. malzeme').selectOption({ label: 'Domates' });
  await page.getByLabel('1. miktar').fill('0,25');
  // 0,25 kg × 40 ₺ = 10 ₺; net 100 ₺ → marj %90
  await expect(page.getByTestId('drawer-margin')).toHaveText('%90');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  const card = page.getByTestId('product-card').filter({ hasText: 'Domates salatası' });
  await expect(card.getByTestId('margin')).toHaveText('%90');

  await card.getByRole('switch').click();
  await expect(card.getByText('Tükendi', { exact: true })).toBeVisible();
  await page.reload();
  await expect(card.getByRole('switch')).toBeChecked();

  // Derin bağlantı ve kârlılık görünümü.
  await page.getByRole('button', { name: 'Domates salatası', exact: true }).click();
  await expect(page).toHaveURL(/urun=/);
  await expect(dialog('Domates salatası').getByLabel('1. miktar')).toHaveValue('0,25');
  await page.keyboard.press('Escape');
  await page.getByRole('radio', { name: 'Kârlılık' }).click();
  await expect(page.getByRole('table', { name: 'Ürün kârlılığı' })).toContainText('Domates salatası');
  await page.goto(at('/menu?yeni=1'));
  await expect(dialog('Yeni ürün')).toBeVisible();
});

test('sayım yap; satın alma oluştur → teslim al → eldeki artar', async () => {
  await page.goto(at('/stok'));
  await page.getByRole('button', { name: 'Domates say' }).click();
  await page.getByLabel('Sayılan miktar (kg)').fill('3,5');
  await expect(dialog('Domates')).toContainText('-6,5 kg');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(onHand()).toHaveText('3,5 kg');

  await page.getByRole('tab', { name: 'Satın alma' }).click();
  await page.getByRole('button', { name: 'Yeni satın alma' }).click();
  await page.getByLabel('Tedarikçi').selectOption({ label: 'Bostan Hali' });
  await page.getByRole('button', { name: 'Par altındakileri ekle (1)' }).click();
  await page.getByLabel('Miktar (kg)').fill('12');
  await page.getByLabel('Birim fiyat').fill('50');
  await page.getByRole('button', { name: 'Sipariş ver' }).click();
  const po = page.getByTestId('po-1');
  await expect(po).toContainText('Yolda');
  await po.getByRole('button', { name: 'Teslim al' }).click();
  await dialog(/Teslim al/).getByRole('button', { name: 'Teslim al' }).click();
  await expect(po).toContainText('Teslim alındı');

  await page.getByRole('tab', { name: 'Malzemeler' }).click();
  await expect(onHand()).toHaveText('15,5 kg');
  await page.getByRole('tab', { name: 'Hareketler' }).click();
  await expect(page.getByRole('cell', { name: '+12 kg' })).toBeVisible();
});

test('personel ve vardiya; çakışma reddedilir', async () => {
  await page.goto(at('/personel?sekme=personel'));
  await page.getByRole('button', { name: 'Personel ekle' }).click();
  await page.getByLabel('Ad soyad').fill('Deniz Garson');
  await page.getByLabel('Saat ücreti').fill('150');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await expect(page.getByRole('list', { name: 'Personel' })).toContainText('Deniz Garson');

  await page.getByRole('tab', { name: 'Vardiya çizelgesi' }).click();
  const add = async (start: string, end: string) => {
    await page.getByRole('button', { name: 'Vardiya ekle', exact: true }).click();
    await dialog('Yeni vardiya').getByLabel('Personel').selectOption({ label: 'Deniz Garson' });
    await page.getByLabel('Başlangıç').fill(start);
    await page.getByLabel('Bitiş').fill(end);
    await page.getByRole('button', { name: 'Kaydet' }).click();
  };
  await add('10:00', '18:00');
  await expect(dialog('Yeni vardiya')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Deniz Garson, 10:00–18:00 vardiyasını düzenle' }).filter({ visible: true })).toBeVisible();
  await add('12:00', '20:00');
  await expect(dialog('Yeni vardiya').getByRole('alert')).toContainText('aynı saatte başka vardiyası var');
  await page.keyboard.press('Escape');
  // 7,5 sa × 150 ₺
  await expect(page.getByText('₺1.125', { exact: true })).toBeVisible();
});

test('rapor aralığı, CSV, grafikler ve gelişmiş rapor kapısı', async () => {
  await page.goto(at('/raporlar'));
  await expect(page.getByText('Bu aralıkta kapanmış adisyon yok.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gelişmiş raporlar planınızda yok' })).toBeVisible();

  // Bir gel-al satışı kapat (servis ekranları P5'in; API'den).
  await page.evaluate(async () => {
    const call = async (method: string, path: string, body?: unknown) => {
      const res = await fetch(`/api/v1${path}`, { method, headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: body ? JSON.stringify(body) : undefined });
      if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${await res.text()}`);
      return res.json();
    };
    const [product] = (await call('GET', '/menu/products')).data;
    await call('POST', `/menu/products/${product.id}/sold-out`, { soldOut: false });
    const check = await call('POST', '/checks', { channel: 'takeaway', customerName: 'Rapor Deneme' });
    const withOrder = await call('POST', `/checks/${check.id}/orders`, { items: [{ productId: product.id, qty: 2 }] });
    for (const order of withOrder.orders) for (const to of ['preparing', 'ready', 'served']) await call('POST', `/orders/${order.id}/status`, { to });
    await call('POST', `/checks/${check.id}/payments`, { method: 'cash', amount: withOrder.total });
  });

  await page.reload();
  await expect(page.getByText('₺220,00').first()).toBeVisible();
  const before = await page.getByTestId('report-range').textContent();
  await page.getByRole('radio', { name: '7 gün' }).click();
  await expect(page).toHaveURL(/gun=7/);
  await expect(page.getByTestId('report-range')).not.toHaveText(before!);

  // Eksen, birim, tooltip, tablo görünümü.
  const chart = page.getByRole('img', { name: 'Günlük ciro' });
  await expect(chart.getByText(/^\d{1,2} [A-ZÇĞİÖŞÜ]\S{2}$/).first()).toBeVisible();
  await expect(chart.getByText('0', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Günlük ciro\s*\(₺\)/ })).toBeVisible();
  const box = (await chart.locator('.recharts-bar-rectangle path').last().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(chart.locator('.recharts-tooltip-wrapper')).toContainText('₺220,00');

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSV indir' }).click()]);
  expect(file.suggestedFilename()).toMatch(/^satislar_.*\.csv$/);
  const chunks: Buffer[] = [];
  for await (const c of await file.createReadStream()) chunks.push(c as Buffer);
  const csv = Buffer.concat(chunks).toString('utf8');
  expect(csv).toContain(';');
  expect(csv).toContain('220');

  setPlan('business');
  await expect(page.getByTestId('heatmap')).toBeVisible();
  await expect(page.getByTestId('prime-cost')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'En çok satanlar' })).toBeVisible();
});

test('planda olmayan özellikte yükseltme ekranı', async () => {
  setPlan('starter');
  await page.goto(at('/stok'));
  await expect(page.getByRole('heading', { name: 'Stok ve satın alma planınızda yok' })).toBeVisible();
  await page.goto(at('/personel'));
  await expect(page.getByRole('heading', { name: 'Personel ve vardiya planınızda yok' })).toBeVisible();
  // Menü açık kalır; reçete bölümü yükseltme notu gösterir.
  await page.goto(at('/menu?yeni=1'));
  await expect(dialog('Yeni ürün')).toContainText('Reçete ve maliyet takibi planınızda yok');
});
