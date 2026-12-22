/* global document, window */
// Ekran davranışı gerektiren senaryolar. api.mjs (MODE=full) aynı işletmede koşulduktan sonra çalıştırın.
//   SLUG=sultan OWNER_EMAIL=... OWNER_PASSWORD=... node tests/senaryo/ui.mjs
// HEADED=1 pencereyi gösterir. Dikkat: işletmedeki TÜM açık adisyonları ödenmiş sayıp kapatır; yalnızca deneme verisinde koşun.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { PORT, PASSWORD, Session, results, check, eq, note, scenario } from './lib.mjs';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require('playwright-core'); }

const SLUG = process.env.SLUG || 'sultan';
const URL_ = (path = '/', sub = SLUG) => `http://${sub}.localhost:${PORT}${path}`;
const email = (k) => `${k}@${SLUG}.test`;
const browser = await pw.chromium.launch({ channel: process.env.CHANNEL || undefined, headless: !process.env.HEADED });
const owner = await new Session(SLUG, process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD).login();

const pages = {};
const errors = [];
async function as(key, viewport = { width: 1440, height: 900 }) {
  const id = `${key}-${viewport.width}`;
  if (pages[id]) return pages[id];
  const ctx = await browser.newContext({ viewport, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', acceptDownloads: true });
  const page = await ctx.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(`${id}: ${e.message}`));
  await login(page, key === 'owner' ? owner.email : email(key), key === 'owner' ? owner.password : PASSWORD);
  return (pages[id] = page);
}
async function login(page, mail, pass) {
  await page.goto(URL_('/giris'));
  await page.getByLabel('E-posta').fill(mail);
  await page.getByLabel('Şifre').fill(pass);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/giris'));
}
const seen = (locator, timeout = 6000) => locator.first().waitFor({ state: 'visible', timeout }).then(() => true, () => false);
const settled = (page) => page.waitForTimeout(1500);
const nav = (page) => page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim()).filter(Boolean));
const table = async (label) => (await owner.get('/tables')).data.find((t) => t.label === label).id;
const product = async (name) => (await owner.get('/menu/products')).data.find((p) => p.name === name).id;
const openChecks = async () => (await owner.get('/checks?status=open&limit=200')).data;
async function closeCheck(id) {
  let c = await owner.get(`/checks/${id}`);
  for (const o of c.orders) for (const to of ['preparing', 'ready', 'served']) if (!['served', 'cancelled'].includes(o.status)) await owner.req('POST', `/orders/${o.id}/status`, { to });
  c = await owner.get(`/checks/${id}`);
  if (c.status === 'open' && c.total > c.paidTotal) await owner.req('POST', `/checks/${id}/payments`, { method: 'cash', amount: c.total - c.paidTotal });
  c = await owner.get(`/checks/${id}`);
  if (c.status === 'open') await owner.req('POST', `/checks/${id}/void`, { reason: 'Test temizliği' });
  if (c.tableId) await owner.req('POST', `/tables/${c.tableId}/clean`, {});
}
const closeAll = async () => { for (const c of await openChecks()) await closeCheck(c.id); };
async function openDrawer(page, label) {
  await page.goto(URL_('/salon'));
  // Salon ilk bölümü açar; masa başka bölümdeyse (masaüstünde) o sekmeye geç.
  const target = page.getByTestId(`table-${label}`).locator('visible=true').first();
  if (!(await seen(target, 3000))) {
    const { sectionId } = (await owner.get('/tables')).data.find((t) => t.label === label);
    const { name } = (await owner.get('/sections')).data.find((s) => s.id === sectionId);
    await page.getByRole('radio', { name, exact: true }).click();
  }
  await target.click();
  return page.getByRole('dialog', { name: `Masa ${label}` });
}
await closeAll();

await scenario('UI GRS-01', 'Giriş, Genel Bakış, çıkış ve geri tuşu', async () => {
  const ctx = await browser.newContext({ locale: 'tr-TR', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await login(page, owner.email, owner.password);
  check(await seen(page.getByText(/Ciro|Genel Bakış/)), 'Genel Bakış açıldı');
  await page.goto(URL_('/ayarlar'));
  await page.getByRole('button', { name: /hesap|Sahip|menü/i }).last().click().catch(() => {});
  const out = page.getByRole('menuitem', { name: /Çıkış/ }).or(page.getByRole('button', { name: /^Çıkış/ }));
  if (await seen(out, 3000)) await out.first().click();
  else throw new Error('çıkış düğmesi bulunamadı');
  await page.waitForURL(/giris/);
  await page.goBack(); await settled(page);
  check(/giris/.test(page.url()) || await seen(page.getByLabel('Şifre'), 3000), `geri tuşu veriyi açmaz (${page.url()})`);
  await ctx.close();
});
await scenario('UI GRS-04', 'Garsonun gördüğü ekranlar', async () => {
  const p = await as('garson1');
  const links = await nav(p); note(`sekmeler: ${links.join(', ')}`);
  check(links.some((l) => /Salon/.test(l)) && !links.some((l) => /Raporlar|Stok/.test(l)), 'Salon var; Raporlar/Stok sekmesi yok (Personel: vardiya çizelgesi salt okunur)');
  for (const path of ['/raporlar', '/stok']) { await p.goto(URL_(path)); check(await seen(p.getByText('Bu sayfa için yetkiniz yok')), `${path} yetki uyarısı`); }
  const d = await openDrawer(p, 'S1');
  await d.getByRole('button', { name: 'Masaya oturt' }).click();
  await d.getByRole('button', { name: 'Sipariş ekle' }).click();
  await d.getByRole('button', { name: /Ayran/ }).click();
  await d.getByRole('button', { name: 'Mutfağa gönder' }).click();
  check(await seen(d.getByRole('region', { name: /Fiş/ })), 'fiş oluştu');
  eq(await d.getByRole('button', { name: /Ödeme al|İndirim/ }).count(), 0, 'Ödeme al / İndirim yok');
  await closeAll();
});
await scenario('UI GRS-05', 'Mutfak rolünün gördüğü ekranlar', async () => {
  const p = await as('mutfak1');
  await p.goto(URL_('/'));
  await p.waitForURL(/mutfak/).catch(() => {});
  check(p.url().includes('/mutfak'), `doğrudan Mutfak açılır (${p.url()})`);
  eq(await p.getByRole('button', { name: 'Yeni sipariş' }).count(), 0, 'Yeni sipariş yok');
  await p.goto(URL_('/stok'));
  check(await seen(p.getByText('Dana kıyma')), 'stok görünür');
  eq(await p.getByRole('columnheader', { name: /maliyet|Değer/i }).count(), 0, 'maliyet/değer sütunu yok');
});
await scenario('UI GRS-06', 'Kasiyer ekranı', async () => {
  const c = await owner.post('/checks', { channel: 'dine_in', tableId: await table('S1'), partySize: 2, force: true });
  await owner.post(`/checks/${c.id}/orders`, { items: [{ productId: await product('Ayran'), qty: 1 }] });
  const p = await as('kasa');
  const d = await openDrawer(p, 'S1');
  check(await seen(d.getByRole('button', { name: 'Ödeme al' })), 'Ödeme al var');
  eq(await d.getByRole('button', { name: /İndirim/ }).count(), 0, 'İndirim yok');
  for (const path of ['/stok', '/raporlar']) { await p.goto(URL_(path)); check(await seen(p.getByText('Bu sayfa için yetkiniz yok')), `${path} yetki uyarısı`); }
  await closeAll();
});
await scenario('UI IZL-04', 'Var olmayan işletme adresi', async () => {
  const p = await (await browser.newContext()).newPage();
  await p.goto(URL_('/giris', 'olmayan-isletme'));
  check(await seen(p.getByText('İşletme bulunamadı')), 'uyarı görünür');
});
async function newOrder(page) {
  await page.goto(URL_('/salon'));
  await page.getByRole('button', { name: 'Yeni sipariş' }).first().click();
  return page.getByRole('dialog', { name: 'Yeni sipariş' });
}
await scenario('UI SIP-05', 'Paket: müşteri adı zorunlu', async () => {
  const d = await newOrder(await as('garson1'));
  await d.getByRole('radio', { name: 'Paket' }).click();
  await d.getByRole('button', { name: /Ayran/ }).click();
  await d.getByRole('button', { name: /Mutfağa gönder|Siparişi gönder/ }).click();
  check(await seen(d.getByText('Müşteri adını yazın.')), 'uyarı');
});
await scenario('UI SIP-06', 'Kurye: adres zorunlu', async () => {
  const d = await newOrder(await as('kasa'));
  await d.getByRole('radio', { name: 'Kurye' }).click();
  await d.getByLabel(/Müşteri/).first().fill('Deneme');
  await d.getByRole('button', { name: /Ayran/ }).click();
  await d.getByRole('button', { name: /Mutfağa gönder|Siparişi gönder/ }).click();
  check(await seen(d.getByText('Teslimat adresini yazın.')), 'uyarı');
});
async function prepareOrder(page, label, name) {
  const d = await openDrawer(page, label);
  await d.getByRole('button', { name: 'Masaya oturt' }).click();
  await d.getByRole('button', { name: 'Sipariş ekle' }).click();
  await d.getByRole('button', { name }).click();
  return d;
}
const ordersOf = async (label) => { const t = await table(label); const c = (await openChecks()).find((x) => x.tableId === t); return c ? (await owner.get(`/checks/${c.id}`)).orders : []; };
await scenario('UI SNR-01', 'Bağlantı kopması', async () => {
  const p = await as('garson2');
  const d = await prepareOrder(p, 'S1', /Izgara Köfte/);
  await p.context().setOffline(true);
  await d.getByRole('button', { name: 'Mutfağa gönder' }).click();
  const warned = await seen(p.getByText(/Sunucuya ulaşılamadı/), 8000);
  check(warned, 'çevrimdışıyken "Sunucuya ulaşılamadı" uyarısı çıkmalı (düğme dönmeye devam ediyor)');
  eq((await ordersOf('S1')).length, 0, 'çevrimdışıyken fiş oluşmaz');
  await p.context().setOffline(false);
  await p.waitForTimeout(4000);
  if (warned) await d.getByRole('button', { name: 'Mutfağa gönder' }).click();
  await settled(p);
  const n = (await ordersOf('S1')).length;
  note(`bağlantı gelince${warned ? ' yeniden gönderildi' : ', kullanıcı bir şey yapmadan'}: ${n} fiş`);
  eq(n, 1, 'bağlantı gelince tek fiş');
  await closeAll();
});
await scenario('UI SNR-02', 'Çift tıklama', async () => {
  const p = await as('garson3');
  const d = await prepareOrder(p, 'S2', /Izgara Köfte/);
  await p.route('**/api/v1/checks/*/orders', async (r) => { await new Promise((x) => setTimeout(x, 800)); await r.continue(); });
  await d.getByRole('button', { name: 'Mutfağa gönder' }).dblclick();
  await p.waitForTimeout(3000);
  eq((await ordersOf('S2')).length, 1, 'tek fiş');
  await p.unroute('**/api/v1/checks/*/orders');
  await closeAll();
});
await scenario('UI SNR-06', 'Telefon görünümü (390 px)', async () => {
  const p = await as('garson4', { width: 390, height: 844 });
  const d = await prepareOrder(p, 'S3', /Ayran/);
  await d.getByRole('button', { name: 'Mutfağa gönder' }).click();
  check(await seen(d.getByRole('region', { name: /Fiş/ })), 'sipariş gönderildi');
  await d.getByRole('button', { name: 'Hesap iste' }).click();
  await settled(p);
  check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'salon: yatay taşma yok');
  for (const path of ['/salon', '/rezervasyonlar', '/']) {
    await p.goto(URL_(path)); await settled(p);
    const w = await p.evaluate(() => document.documentElement.scrollWidth);
    check(w <= 391, `${path} genişlik ${w}px`);
  }
  await closeAll();
});
await closeAll(); // önceki senaryo yarıda kaldıysa masa dolu kalmasın
await scenario('UI MTF-04', 'Mutfak istasyon filtresi ekranı', async () => {
  const c = await owner.post('/checks', { channel: 'dine_in', tableId: await table('S1'), partySize: 1, force: true });
  await owner.post(`/checks/${c.id}/orders`, { items: [{ productId: await product('Adana Kebap'), qty: 1 }, { productId: await product('Çoban Salata'), qty: 1 }] });
  const p = await as('mutfak1');
  await p.goto(URL_('/mutfak'));
  const ticket = p.getByTestId('ticket').filter({ hasText: 'Masa S1' });
  check(await seen(ticket), 'fiş görünür');
  await ticket.first().getByRole('button', { name: 'Başla' }).click();
  await settled(p);
  eq(await ticket.first().getAttribute('data-status'), 'preparing', 'Hazırlanıyor');
  await closeAll();
});
await scenario('UI SIP-10', 'Ürün formu uyarıları', async () => {
  const p = await as('mudur');
  await p.goto(URL_('/menu'));
  await p.getByRole('button', { name: /Yeni ürün/ }).first().click();
  const d = p.getByRole('dialog');
  await d.getByRole('button', { name: /Kaydet|Ekle/ }).last().click();
  check(await seen(d.getByText('Ürün adı gerekli.')), 'ad uyarısı');
  check(await seen(d.getByText('Geçerli bir fiyat girin.')), 'fiyat uyarısı');
});
await scenario('UI RAP-03', 'CSV indir düğmesi', async () => {
  const p = await as('mudur');
  await p.goto(URL_('/raporlar'));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'CSV indir' }).click()]);
  check(dl.suggestedFilename().endsWith('.csv'), dl.suggestedFilename());
});
await scenario('UI KUR-04', 'Plan dışı özellik ekranı', async () => {
  const p = await as('mudur');
  await p.goto(URL_('/raporlar')); await settled(p);
  check(await seen(p.getByText(/planınızda yok|Planınızda yok|İşletme planı/i)), 'Profesyonel planda gelişmiş raporlar kilitli görünür');
});
await closeAll(); // önceki senaryo yarıda kaldıysa masa dolu kalmasın
await scenario('UI Ş-13', 'Rezervasyon oturtma listesinde dolu masalar görünmemeli', async () => {
  const c = await owner.post('/checks', { channel: 'dine_in', tableId: await table('S1'), partySize: 1, force: true });
  const name = `Liste Deneme ${Date.now() % 10000}`;
  const r = await owner.post('/reservations', { guestName: name, partySize: 2, tableId: null, startsAt: new Date(Date.now() + 3600000).toISOString() });
  const p = await as('garson5');
  await p.goto(URL_('/rezervasyonlar'));
  await p.getByRole('radio', { name: 'Liste' }).click().catch(() => {});
  await p.getByRole('article', { name: `${name} rezervasyonu` }).getByRole('button', { name: 'Oturt' }).click();
  const d = p.getByRole('dialog', { name: `${name} için masa` });
  await settled(p);
  const options = await d.locator('option').allInnerTexts();
  check(options.some((o) => o.startsWith('S2 ·')), `masa listesi geldi (${options.length})`);
  check(!options.some((o) => o.startsWith('S1 ·')), 'dolu S1 listede olmamalı');
  await owner.req('POST', `/reservations/${r.id}/status`, { to: 'cancelled' });
  await closeCheck(c.id);
});
await scenario('UI GRS-12', 'Ayarlar → Tüm cihazlardan çıkış', async () => {
  const a = await (await browser.newContext({ locale: 'tr-TR' })).newPage();
  const b = await (await browser.newContext({ locale: 'tr-TR' })).newPage();
  await login(a, email('garson4'), PASSWORD); await login(b, email('garson4'), PASSWORD);
  await a.goto(URL_('/ayarlar/hesap'));
  await a.getByRole('button', { name: 'Tüm cihazlardan çıkış yap' }).click();
  await a.getByRole('dialog').getByRole('button', { name: /Çıkış/ }).click();
  await a.waitForURL(/giris/);
  await b.goto(URL_('/salon'));
  check(await seen(b.getByLabel('Şifre')), 'ikinci tarayıcı giriş ekranında');
});

await closeAll();
await scenario('UI HATA', 'Sayfa hatası (JavaScript) oluşmadı', async () => eq(errors, [], 'hatalar'));
await browser.close();
const count = (s) => results.filter((r) => r.status === s).length;
console.log(`\nTOPLAM ${results.length} — geçti ${count('GEÇTİ')}, kaldı ${count('KALDI')}`);
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(results, null, 1));
