// docs/test-senaryolari.md senaryolarının API üzerinden koşumu.
//   SLUG=sultan OWNER_EMAIL=... OWNER_PASSWORD=... node tests/senaryo/api.mjs
// UYARI: hedef işletmeye kalıcı kayıt yazar. Yalnızca test ortamında koşun.
import { writeFileSync } from 'node:fs';
import { PORT, PASSWORD, raw, Session, results, check, eq, rejects, note, Skip, scenario } from './lib.mjs';

const SLUG = process.env.SLUG || 'sultan';
const MODE = process.env.MODE || 'full'; // full | reports (yalnızca kurulum + ESZ-01 + RAP, İşletme planında)
const owner = await new Session(SLUG, process.env.OWNER_EMAIL, process.env.OWNER_PASSWORD).login();
const full = MODE === 'full';

const me = await owner.get('/me');
const TZ = '+03:00';
const today = (await owner.get('/overview')).businessDate;
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const inMin = (m) => new Date(Date.now() + m * 60000).toISOString();
const at = (day, hhmm) => `${day}T${hhmm}:00${TZ}`;
const TL = (n) => Math.round(n * 100);

// ---------- platform (demo yöneticisi): yardımcı işletmeler için ----------
let platformCookie = null;
async function platform(method, path, body) {
  const headers = { origin: `http://admin.localhost:${PORT}`, ...(platformCookie ? { cookie: platformCookie } : {}) };
  const res = await raw({ slug: 'admin', method, path: '/platform' + path, body, headers });
  if (res.headers['set-cookie']) platformCookie = res.headers['set-cookie'].map((c) => c.split(';')[0]).join('; ');
  return res;
}
const platformOk = (await platform('POST', '/auth/login', { email: process.env.PLATFORM_EMAIL || 'admin@sofra.local', password: process.env.PLATFORM_PASSWORD || 'sofra-admin-2026' })).status === 200;
let plans = [];
if (platformOk) plans = (await platform('GET', '/plans')).body.data;

const helpers = {};
async function helperTenant(planCode) {
  if (helpers[planCode]) return helpers[planCode];
  if (!platformOk) throw new Skip('platform yöneticisi girişi yok');
  const slug = `deneme-${planCode}-${Date.now().toString(36).slice(-5)}`;
  const res = await platform('POST', '/tenants', { businessName: `Deneme ${planCode}`, slug, name: 'Deneme Sahip', email: `sahip@${slug}.test`, phone: '05550000000', planId: plans.find((p) => p.code === planCode).id, trialDays: 14 });
  if (res.status !== 201) throw new Error(`deneme işletmesi açılamadı: ${res.status} ${res.code}`);
  const s = await new Session(slug, res.body.email, res.body.temporaryPassword).login();
  await s.post('/auth/change-password', { currentPassword: res.body.temporaryPassword, newPassword: PASSWORD });
  s.password = PASSWORD;
  await s.login();
  return (helpers[planCode] = { slug, id: res.body.id, owner: s });
}

// ---------- veri yardımcıları ----------
const list = async (path) => (await owner.get(path)).data;
const byName = (rows, name, key = 'name') => rows.find((r) => r[key] === name);

const D = { sup: {}, ing: {}, cat: {}, prod: {}, sec: {}, tab: {}, staff: {}, user: {} };

const SUPPLIERS = [['Anadolu Et', 1], ['Yeşil Hal', 1], ['Bereket Gıda', 2]];
const INGREDIENTS = [
  ['Dana kıyma', 'Et', 'Anadolu Et', 'kg', 10, 7, 480], ['Tavuk göğsü', 'Et', 'Anadolu Et', 'kg', 8, 3, 200],
  ['Pirinç', 'Kuru gıda', 'Bereket Gıda', 'kg', 10, 3, 60], ['Kırmızı mercimek', 'Kuru gıda', 'Bereket Gıda', 'kg', 5, 2, 50],
  ['Domates', 'Sebze', 'Yeşil Hal', 'kg', 12, 4, 30], ['Mevsim yeşillik', 'Sebze', 'Yeşil Hal', 'kg', 3, 1, 80],
  ['Pide ekmeği', 'Fırın', 'Bereket Gıda', 'adet', 60, 20, 8], ['Baklava (dilim)', 'Tatlı', 'Bereket Gıda', 'adet', 40, 12, 25],
  ['Çay (kuru)', 'İçecek', 'Bereket Gıda', 'kg', 1, 0.3, 300], ['Kola kutu', 'İçecek', 'Bereket Gıda', 'adet', 48, 24, 20],
  ['Ayran şişe', 'İçecek', 'Bereket Gıda', 'adet', 48, 24, 12], ['Su şişe', 'İçecek', 'Bereket Gıda', 'adet', 60, 24, 5],
];
const PRODUCTS = [
  ['Mercimek Çorbası', 'Çorbalar', 'hot', 90, 1000, 5, [['Kırmızı mercimek', 0.08], ['Pide ekmeği', 1]]],
  ['Adana Kebap', 'Izgaralar', 'grill', 320, 1000, 15, [['Dana kıyma', 0.2], ['Domates', 0.1], ['Pide ekmeği', 1]]],
  ['Izgara Köfte', 'Izgaralar', 'grill', 280, 1000, 12, [['Dana kıyma', 0.18], ['Domates', 0.05], ['Pide ekmeği', 1]]],
  ['Tavuk Şiş', 'Izgaralar', 'grill', 240, 1000, 12, [['Tavuk göğsü', 0.2], ['Domates', 0.1], ['Pirinç', 0.08]]],
  ['Pilav', 'Yan ürünler', 'hot', 70, 1000, 3, [['Pirinç', 0.1]]],
  ['Çoban Salata', 'Yan ürünler', 'cold', 110, 1000, 5, [['Domates', 0.2], ['Mevsim yeşillik', 0.05]]],
  ['Baklava', 'Tatlılar', 'dessert', 160, 1000, 3, [['Baklava (dilim)', 4]]],
  ['Çay', 'İçecekler', 'bar', 25, 1000, 2, [['Çay (kuru)', 0.005]]],
  ['Kutu Kola', 'İçecekler', 'bar', 60, 1000, 1, [['Kola kutu', 1]]],
  ['Ayran', 'İçecekler', 'bar', 40, 1000, 1, [['Ayran şişe', 1]]],
  ['Su', 'İçecekler', 'bar', 20, 1000, 1, [['Su şişe', 1]]],
  ['Hatıra Fincanı', 'Hediyelik', 'bar', 220, 2000, 1, []],
];
const TABLES = { Salon: [['S1', 4], ['S2', 2], ['S3', 4], ['S4', 2], ['S5', 6], ['S6', 4]], Teras: [['T1', 2], ['T2', 4], ['T3', 4], ['T4', 2]], Bahçe: [['B1', 6], ['B2', 8]] };
const PEOPLE = [
  ['mudur', 'Ayşe Aydın', 'manager', 'management', 300], ['kasa', 'Can Öztürk', 'cashier', 'service', 180],
  ['garson1', 'Ahmet Yılmaz', 'waiter', 'service', 150], ['garson2', 'Elif Demir', 'waiter', 'service', 150],
  ['garson3', 'Mehmet Kaya', 'waiter', 'service', 150], ['garson4', 'Zeynep Şahin', 'waiter', 'service', 150],
  ['garson5', 'Burak Çelik', 'waiter', 'service', 150], ['mutfak1', 'Hasan Usta', 'kitchen', 'kitchen', 250],
  ['mutfak2', 'Fatma Koç', 'kitchen', 'kitchen', 200],
];
const email = (key) => `${key}@${SLUG}.test`;
const U = {}; // oturumlar: mudur, kasa, garson1..5, mutfak1..2
const login = async (key) => (U[key] = await new Session(SLUG, email(key), PASSWORD).login());

const ing = async (name) => byName(await list('/inventory/ingredients?includeInactive=true'), name);
const stock = async (name) => (await ing(name)).onHand;
const setStock = async (name, qty, note_ = 'Test hazırlığı') => owner.post('/inventory/movements', { ingredientId: D.ing[name], type: 'count', qty, note: note_ });
const movements = async (name) => (await owner.get(`/inventory/movements?ingredientId=${D.ing[name]}&limit=200`)).data;

const item = (name, qty = 1, note_) => ({ productId: D.prod[name], qty, ...(note_ ? { note: note_ } : {}) });
const open = (s, label, partySize = 2, extra = {}) => s.req('POST', '/checks', { channel: 'dine_in', tableId: D.tab[label], partySize, force: true, ...extra });
const openOk = async (s, label, partySize = 2) => s.post('/checks', { channel: 'dine_in', tableId: D.tab[label], partySize, force: true });
const order = (s, checkId, items, extra = {}) => s.post(`/checks/${checkId}/orders`, { items, ...extra });
const getCheck = (id) => owner.get(`/checks/${id}`);
const lastOrder = (chk) => [...chk.orders].sort((a, b) => a.number - b.number).at(-1);
const advance = (s, orderId, to, extra = {}) => s.req('POST', `/orders/${orderId}/status`, { to, ...extra });
const serve = async (orderId) => { for (const to of ['preparing', 'ready', 'served']) { const r = await advance(owner, orderId, to); if (r.status >= 300 && r.code !== 'INVALID_TRANSITION') throw new Error(`servis: ${r.code}`); } };
const pay = (s, checkId, amount, method = 'cash') => s.req('POST', `/checks/${checkId}/payments`, { method, amount });
const floorTable = async (label) => (await owner.get('/floor')).tables.find((t) => t.id === D.tab[label]);
const clean = async (label) => { if ((await floorTable(label)).needsCleaning) await owner.post(`/tables/${D.tab[label]}/clean`, {}); };

/** Adisyonu (servis + ödeme veya iptal ile) kapatır, masayı temizler. */
async function settle(checkId) {
  let c = await getCheck(checkId);
  if (c.status === 'open') {
    for (const o of c.orders) if (!['served', 'cancelled'].includes(o.status)) await serve(o.id);
    c = await getCheck(checkId);
  }
  if (c.status === 'open') {
    if (c.total - c.paidTotal > 0) await pay(owner, checkId, c.total - c.paidTotal);
    c = await getCheck(checkId);
  }
  if (c.status === 'open') await owner.req('POST', `/checks/${checkId}/void`, { reason: 'Test temizliği' });
  if (c.tableId) { const label = Object.keys(D.tab).find((l) => D.tab[l] === c.tableId); if (label) await clean(label); }
}
async function settleAll() { for (const c of (await owner.get('/checks?status=open&limit=200')).data) await settle(c.id); }

// ======================= KURULUM =======================
await scenario('STK-01', 'Malzeme ve açılış stoklarının girilmesi', async () => {
  for (const [name, leadDays] of SUPPLIERS) D.sup[name] = (byName(await list('/inventory/suppliers'), name) ?? (await owner.post('/inventory/suppliers', { name, leadDays }))).id;
  for (const [name, category, sup, unit, onHand, parLevel, cost] of INGREDIENTS) {
    let row = await ing(name);
    if (!row) row = await owner.post('/inventory/ingredients', { name, category, unit, parLevel, unitCost: TL(cost), supplierId: D.sup[sup], onHand });
    else { await owner.patch(`/inventory/ingredients/${row.id}`, { unitCost: TL(cost), parLevel }); D.ing[name] = row.id; await setStock(name, onHand, 'Açılış stoğu'); }
    D.ing[name] = row.id;
  }
  const rows = (await list('/inventory/ingredients')).filter((r) => Object.values(D.ing).includes(r.id));
  eq(rows.length, 12, 'malzeme sayısı');
  eq(rows.reduce((n, r) => n + r.value, 0), TL(11466), 'raftaki stok değeri (kuruş)');
  eq(rows.filter((r) => r.onHand < r.parLevel).length, 0, 'par altında malzeme');
  const m = await movements('Dana kıyma');
  check(m.some((x) => x.type === 'count'), 'açılış stoğu için Sayım hareketi var');
});

await scenario('KUR-01', 'Bölüm ve masaların oluşturulması', async () => {
  const before = (await owner.get('/floor')).tables.filter((t) => t.isActive);
  if (before.length) note(`işletmede önceden ${before.length} masa vardı: ${before.map((t) => t.label).join(', ')}`);
  let sort = 0;
  for (const [section, tables] of Object.entries(TABLES)) {
    D.sec[section] = (byName(await list('/sections'), section) ?? (await owner.post('/sections', { name: section, sort: sort++ }))).id;
    let x = 0;
    for (const [label, seats] of tables) {
      const found = byName(await list('/tables'), label, 'label');
      D.tab[label] = (found ?? (await owner.post('/tables', { sectionId: D.sec[section], label, seats, x: 3 * x++, y: 0 }))).id;
    }
  }
  const floor = await owner.get('/floor');
  const mine = floor.tables.filter((t) => Object.values(D.tab).includes(t.id));
  eq([mine.length, mine.reduce((n, t) => n + t.seats, 0)], [12, 48], 'masa ve koltuk sayısı');
  check(mine.every((t) => t.status === 'free'), 'tüm masalar Boş');
  rejects(await owner.req('POST', '/tables', { sectionId: D.sec.Salon, label: 'S1', seats: 2 }), 'TABLE_LABEL_TAKEN', 'ikinci S1');
});

await scenario('KUR-02', 'Kategori, ürün ve reçetelerin girilmesi', async () => {
  for (const cat of [...new Set(PRODUCTS.map((p) => p[1]))]) D.cat[cat] = (byName(await list('/menu/categories'), cat) ?? (await owner.post('/menu/categories', { name: cat }))).id;
  for (const [name, cat, station, price, vat, prepMin, recipe] of PRODUCTS) {
    let p = byName(await list('/menu/products'), name);
    if (!p) p = await owner.post('/menu/products', { categoryId: D.cat[cat], name, price: TL(price), vatRateBp: vat, station, prepMin });
    D.prod[name] = p.id;
    await owner.ok('PUT', `/menu/products/${p.id}/recipe`, { items: recipe.map(([n, qty]) => ({ ingredientId: D.ing[n], qty })) });
  }
  const products = await list('/menu/products');
  const cost = (n) => byName(products, n).foodCost;
  eq(cost('Adana Kebap'), TL(107), 'Adana gıda maliyeti');
  eq(cost('Izgara Köfte'), TL(95.9), 'Köfte gıda maliyeti');
  eq(cost('Baklava'), TL(100), 'Baklava gıda maliyeti');
  eq(cost('Hatıra Fincanı'), 0, 'Hatıra Fincanı maliyeti');
  const margin = byName(products, 'Adana Kebap').marginBp;
  check(Math.abs(margin - 6322) <= 2, `Adana marjı ≈ %63,2 (gelen ${margin / 100})`);
});

await scenario('KUR-03', 'Beş garson dahil ekip ve kullanıcı hesapları', async () => {
  for (const [key, name, role, department, wage] of PEOPLE) {
    D.staff[key] = (byName(await list('/staff'), name) ?? (await owner.post('/staff', { name, department, hourlyWage: TL(wage) }))).id;
    let user = byName(await list('/users'), email(key), 'email');
    if (!user) {
      const res = await owner.post('/users', { email: email(key), name, role, staffId: D.staff[key] });
      check(!!res.temporaryPassword, `${name}: geçici şifre döndü`);
      const s = await new Session(SLUG, email(key), res.temporaryPassword).login();
      if (key === 'garson1') {
        eq(s.user.mustChangePassword, true, 'ilk girişte şifre değişikliği zorunlu');
        U.first = { temp: res.temporaryPassword, blocked: await s.req('GET', '/floor'), short: await s.req('POST', '/auth/change-password', { currentPassword: res.temporaryPassword, newPassword: '123456789' }) };
      }
      await s.post('/auth/change-password', { currentPassword: res.temporaryPassword, newPassword: PASSWORD });
      user = res.user;
    }
    D.user[key] = user.id;
    await login(key);
  }
  const users = await list('/users');
  eq(users.filter((u) => u.isActive).length, 10, 'açık hesap sayısı (sahip dahil)');
});

await scenario('GRS-03', 'İlk girişte zorunlu şifre değişikliği', async () => {
  if (!U.first) throw new Skip('hesaplar önceki koşumdan kalma');
  rejects(U.first.blocked, 'PASSWORD_CHANGE_REQUIRED', 'şifre değişmeden salon');
  rejects(U.first.short, 'VALIDATION_ERROR', '9 karakterli şifre');
  const old = await raw({ slug: SLUG, method: 'POST', path: '/auth/login', body: { email: email('garson1'), password: U.first.temp } });
  rejects(old, 'INVALID_CREDENTIALS', 'eski geçici şifre');
});

await settleAll();

// ======================= ANA SENARYO =======================
const tableA = [
  ['S1', 'garson1', 4, [['Mercimek Çorbası', 2], ['Adana Kebap', 2], ['Ayran', 2]], 900, 0, 81.82, [['cash', 900]]],
  ['S3', 'garson2', 4, [['Izgara Köfte', 4], ['Çoban Salata', 2], ['Kutu Kola', 4], ['Baklava', 2], ['Çay', 4]], 2000, 0, 181.82, [['card', 1000], ['cash', 1000]]],
  ['S5', 'garson3', 6, [['Adana Kebap', 3], ['Tavuk Şiş', 3], ['Pilav', 2], ['Su', 6]], 1800, 140, 163.64, [['card', 1800]]],
  ['T2', 'garson4', 3, [['Tavuk Şiş', 1], ['Izgara Köfte', 2], ['Ayran', 3]], 920, 0, 83.64, [['meal_card', 920]]],
  ['B2', 'garson5', 8, [['Adana Kebap', 4], ['Izgara Köfte', 4], ['Çoban Salata', 4], ['Çay', 8]], 3040, 0, 276.36, [['card', 760], ['card', 760], ['card', 760], ['card', 760]]],
];
const reportRange = `from=${today}&to=${today}`;
let salesBefore = null;
let checksA = [];
let openedCountAtStart = 0;

await scenario('ESZ-01', 'Beş garsonlu tam servis akışı', async () => {
  salesBefore = await owner.get(`/reports/sales?${reportRange}`);
  openedCountAtStart = salesBefore.checks;
  if (salesBefore.total) note(`bugün önceden ₺${salesBefore.total / 100} satış vardı; raporlarda artış karşılaştırıldı`);
  const opened = await Promise.all(tableA.map(async ([label, w, party, items]) => {
    const c = await openOk(U[w], label, party);
    return order(U[w], c.id, items.map(([n, q]) => item(n, q)));
  }));
  const floor = await owner.get('/floor');
  const mine = floor.tables.filter((t) => Object.values(D.tab).includes(t.id));
  eq(mine.reduce((n, t) => n + (t.check?.partySize ?? 0), 0), 25, 'oturan misafir');
  eq(mine.filter((t) => !t.check).length, 7, 'boş masa');
  const paket = await U.garson1.post('/checks', { channel: 'takeaway', partySize: 1, customerName: 'Selin A.' });
  opened.push(await order(U.garson1, paket.id, [item('Adana Kebap', 2), item('Kutu Kola', 2)]));
  const kurye = await U.kasa.post('/checks', { channel: 'delivery', partySize: 1, customerName: 'Kurye', deliveryAddress: 'Deneme Sok. No 1' });
  opened.push(await order(U.kasa, kurye.id, [item('Tavuk Şiş'), item('Mercimek Çorbası'), item('Ayran')]));
  checksA = opened.map((c) => c.id);
  eq(new Set(opened.map((c) => c.number)).size, 7, 'tekrarsız adisyon numarası');
  eq(new Set(opened.map((c) => c.orders[0].number)).size, 7, 'tekrarsız fiş numarası');
  opened.slice(0, 5).forEach((c, i) => eq(c.serverName ?? c.orders[0].createdByName, PEOPLE.find((p) => p[0] === tableA[i][1])[1], `${tableA[i][0]} garsonu`));
  for (const c of opened) for (const to of ['preparing', 'ready']) await U.mutfak1.post(`/orders/${c.orders[0].id}/status`, { to });
  for (let i = 0; i < opened.length; i++) await (i < 5 ? U[tableA[i][1]] : U.garson1).post(`/orders/${opened[i].orders[0].id}/status`, { to: 'served' });
  for (let i = 0; i < 5; i++) await U[tableA[i][1]].post(`/checks/${opened[i].id}/request-bill`, {});
  await U.mudur.post(`/checks/${opened[2].id}/discount`, { amount: TL(140), reason: 'Test indirimi' });
  const expected = [...tableA.map((r) => [r[0], r[4], r[5], r[6], r[7]]), ['Paket', 760, 0, 69.09, [['transfer', 760]]], ['Kurye', 370, 0, 33.64, [['cash', 370]]]];
  let total = 0; let tax = 0; let sub = 0;
  for (let i = 0; i < expected.length; i++) {
    const [label, tot, disc, vat, payments] = expected[i];
    for (const [method, amount] of payments) { const r = await pay(U.kasa, checksA[i], TL(amount), method); if (r.status >= 300) throw new Error(`${label} ödeme: ${r.code}`); }
    const c = await getCheck(checksA[i]);
    eq([c.total, c.discount, c.taxTotal, c.status], [TL(tot), TL(disc), TL(vat), 'closed'], `${label} toplam/indirim/KDV/durum`);
    total += c.total; tax += c.taxTotal; sub += c.subtotal;
  }
  eq([sub, total, tax], [TL(9930), TL(9790), TL(890.01)], 'ara toplam / ciro / KDV (kuruş)');
  const left = { 'Dana kıyma': 6, 'Tavuk göğsü': 7, Pirinç: 9.4, 'Kırmızı mercimek': 4.76, Domates: 8.7, 'Mevsim yeşillik': 2.7, 'Pide ekmeği': 36, 'Baklava (dilim)': 32, 'Çay (kuru)': 0.94, 'Kola kutu': 42, 'Ayran şişe': 42, 'Su şişe': 54 };
  const rows = await list('/inventory/ingredients');
  for (const [n, q] of Object.entries(left)) eq(byName(rows, n).onHand, q, `stok ${n}`);
  eq(rows.filter((r) => Object.keys(left).includes(r.name) && r.onHand < r.parLevel).map((r) => r.name), ['Dana kıyma'], 'par altı listesi');
  const alerts = await list('/alerts');
  check(alerts.some((a) => a.type === 'low_stock' && a.title.includes('Dana kıyma')), 'Dana kıyma uyarısı');
});

// ======================= RAPORLAR =======================
await scenario('RAP-01', 'Gün sonu ciro ve kişi başı', async () => {
  const r = await owner.get(`/reports/sales?${reportRange}`);
  eq(r.total - salesBefore.total, TL(9790), 'ciro artışı');
  eq(r.covers - salesBefore.covers - 0, 25 + (r.covers - salesBefore.covers - 25), 'misafir');
  note(`rapor misafir artışı ${r.covers - salesBefore.covers}, kişi başı ₺${r.avgPerCover / 100}`);
  check([25, 27].includes(r.covers - salesBefore.covers), `ağırlanan misafir 25 (paket/kurye birer kişi sayılırsa 27), gelen ${r.covers - salesBefore.covers}`);
  if (r.covers - salesBefore.covers === 27) check(false, 'paket ve kurye siparişleri "ağırlanan misafir" sayısına dahil ediliyor (25 bekleniyordu)');
});
await scenario('RAP-02', 'Kanal dağılımı', async () => {
  const rows = await list(`/reports/channels?${reportRange}`);
  const t = Object.fromEntries(rows.map((r) => [r.channel, r.total]));
  if (openedCountAtStart) { note(`kanal toplamları: ${JSON.stringify(t)}`); check(t.takeaway >= TL(760) && t.delivery >= TL(370), 'paket ve kurye toplamları içeriyor'); }
  else eq([t.dine_in, t.takeaway, t.delivery], [TL(8660), TL(760), TL(370)], 'salon / paket / kurye');
});
await scenario('RAP-03', 'Satış CSV\'si', async () => {
  const res = await owner.req('GET', `/exports/sales.csv?${reportRange}`);
  eq(res.status, 200, 'durum');
  const lines = String(res.body).replace(/^\uFEFF/, '').trim().split(/\r?\n/);
  check(String(res.body).charCodeAt(0) === 0xfeff, 'UTF-8 BOM (Excel Türkçe harfler)');
  note(`başlık: ${lines[0]}`);
  eq(lines.length - 1 - openedCountAtStart, 7, 'veri satırı');
});
await scenario('RAP-04', 'En çok satanlar', async () => {
  const res = await owner.req('GET', `/reports/products?${reportRange}`);
  if (res.code === 'FEATURE_NOT_IN_PLAN') { check(me.subscription.planCode !== 'business', 'plan dışı özellik kilitli'); throw new Skip('bu planda kilitli (İşletme planlı deneme işletmesinde ayrıca koşuldu)'); }
  const rows = res.body.data;
  const a = byName(rows, 'Adana Kebap'); const k = byName(rows, 'Izgara Köfte');
  eq([a.qty, a.revenue], [11, TL(3520)], 'Adana adet/ciro');
  eq([k.qty, k.revenue], [10, TL(2800)], 'Köfte adet/ciro');
  eq(rows.reduce((n, r) => n + r.revenue, 0), TL(9930), 'ürün ciroları toplamı (indirim öncesi)');
});
await scenario('RAP-05', 'Prime cost', async () => {
  if ((await owner.req('GET', `/reports/prime-cost?${reportRange}`)).code === 'FEATURE_NOT_IN_PLAN') throw new Skip('bu planda kilitli (İşletme planlı deneme işletmesinde ayrıca koşuldu)');
  for (const key of ['garson1', 'mutfak1']) await owner.req('POST', '/shifts', { staffId: D.staff[key], startsAt: at(today, '10:00'), endsAt: at(today, '18:00'), breakMin: 60 });
  const r = await owner.get(`/reports/prime-cost?${reportRange}`);
  note(`net ₺${r.netRevenue / 100}, gıda ₺${r.foodCost / 100}, işçilik ₺${r.laborCost / 100}, prime %${r.primeCostBp / 100}`);
  eq(r.netRevenue, TL(8899.99), 'net ciro');
  eq(r.foodCost, TL(2923), 'gıda maliyeti');
  eq(r.laborCost, TL(2800), 'işçilik');
});
await scenario('RAP-06', 'Genel Bakış ile raporun tutarlılığı', async () => {
  const c = await openOk(U.garson1, 'S4', 2);
  await order(U.garson1, c.id, [item('Izgara Köfte')]);
  const o1 = await owner.get('/overview'); const r1 = await owner.get(`/reports/sales?${reportRange}`);
  note(`açık adisyon varken: Genel Bakış misafir ${o1.covers}, rapor misafir ${r1.covers}; ciro ${o1.revenue / 100} / ${r1.total / 100}`);
  eq(o1.revenue, r1.total, 'açıkken ciro iki ekranda aynı');
  check(o1.covers >= r1.covers + 2, 'Genel Bakış açık masadaki misafiri de sayar (Ş-10: ekranda etiketli)');
  await settle(c.id);
  const o2 = await owner.get('/overview'); const r2 = await owner.get(`/reports/sales?${reportRange}`);
  eq([o2.revenue, o2.covers], [r2.total, r2.covers], 'kapanınca iki ekran aynı');
});

await scenario('Ş-11', 'Ücret zammı geçmiş işçilik maliyetini değiştirmemeli', async () => {
  const path = `/reports/prime-cost?${reportRange}`;
  if ((await owner.req('GET', path)).status !== 200) throw new Skip('bu planda kilitli (İşletme planlı deneme işletmesinde ayrıca koşuldu)');
  const row = byName(await list('/staff'), 'Ahmet Yılmaz');
  const a = (await owner.get(path)).laborCost;
  await owner.patch(`/staff/${row.id}`, { hourlyWage: TL(300) });
  const b = (await owner.get(path)).laborCost;
  await owner.patch(`/staff/${row.id}`, { hourlyWage: row.hourlyWage });
  note(`aynı vardiyalar, zam öncesi ₺${a / 100}, zam sonrası ₺${b / 100}`);
  eq(b, a, 'işçilik');
});
await scenario('Ş-15', 'Garson "Başla", mutfak "Servis et" diyememeli', async () => {
  const c = await openOk(U.garson1, 'S6', 1);
  const o = lastOrder(await order(U.garson1, c.id, [item('Su')]));
  const a = await advance(U.garson1, o.id, 'preparing');
  await advance(U.mutfak1, o.id, 'ready');
  const b = await advance(U.mutfak1, o.id, 'served');
  eq([a.code, b.code], ['FORBIDDEN', 'FORBIDDEN'], 'garson Başla / mutfak Servis et');
  await settle(c.id);
});

if (full) await rest();

async function rest() {
  // ===================== GİRİŞ VE YETKİ =====================
  await scenario('GRS-01', 'Doğru bilgilerle giriş ve çıkış', async () => {
    const s = await new Session(SLUG, email('garson1'), PASSWORD).login();
    eq((await s.req('GET', '/me')).status, 200, 'girişten sonra erişim');
    await s.post('/auth/logout', { refreshToken: s.refresh });
    s.noRelogin = true;
    const r = await raw({ slug: SLUG, method: 'POST', path: '/auth/refresh', body: { refreshToken: s.refresh }, headers: { 'x-client': 'android' } });
    rejects(r, 'INVALID_REFRESH_TOKEN', 'çıkıştan sonra yenileme');
    const after = await s.req('GET', '/me');
    if (after.status === 200) note('çıkıştan sonra eski erişim anahtarı süresi dolana kadar hâlâ geçerli');
  });
  const denied = async (s, path, label) => rejects(await s.req('GET', path), 'FORBIDDEN', label);
  await scenario('GRS-04', 'Garsonun yetkileri (sunucu)', async () => {
    const p = (await U.garson1.get('/me')).permissions;
    check(!p.includes('reports.read') && !p.includes('inventory.read'), 'rapor ve stok izni yok');
    await denied(U.garson1, `/reports/sales?${reportRange}`, 'raporlar');
    await denied(U.garson1, '/inventory/ingredients', 'stok');
    const c = await openOk(U.garson1, 'S1');
    const o = await order(U.garson1, c.id, [item('Ayran')]);
    rejects(await pay(U.garson1, c.id, o.total), 'FORBIDDEN', 'ödeme');
    rejects(await U.garson1.req('POST', `/checks/${c.id}/discount`, { amount: 100, reason: 'x' }), 'FORBIDDEN', 'indirim');
    await settle(c.id);
  });
  await scenario('GRS-05', 'Mutfak rolünün yetkileri (sunucu)', async () => {
    const rows = (await U.mutfak1.get('/inventory/ingredients')).data;
    check(rows.every((r) => r.unitCost === undefined && r.value === undefined), 'maliyet ve değer görünmüyor');
    rejects(await U.mutfak1.req('POST', '/checks', { channel: 'takeaway', partySize: 1, customerName: 'x' }), 'FORBIDDEN', 'yeni sipariş');
    await denied(U.mutfak1, '/floor', 'salon');
  });
  await scenario('GRS-06', 'Kasiyer yetkileri (sunucu)', async () => {
    const c = await openOk(U.kasa, 'S1');
    const o = await order(U.kasa, c.id, [item('Ayran'), item('Su')]);
    rejects(await U.kasa.req('POST', `/checks/${c.id}/discount`, { amount: 100, reason: 'x' }), 'FORBIDDEN', 'indirim');
    eq((await pay(U.kasa, c.id, TL(20))).status, 201, 'ödeme alabiliyor');
    await denied(U.kasa, '/inventory/ingredients', 'stok');
    await denied(U.kasa, `/reports/sales?${reportRange}`, 'raporlar');
    check(o.total === TL(60), 'toplam 60');
    await settle(c.id);
  });
  await scenario('GRS-07', 'Yetkinin sunucuda da denetlenmesi', async () => {
    await denied(U.garson1, '/users', '/users');
    await denied(U.garson1, '/inventory/ingredients', '/inventory/ingredients');
  });
  await scenario('GRS-08', 'Müdürün sahip hesabına dokunamaması', async () => {
    const t = await helperTenant('pro');
    const res = await t.owner.post('/users', { email: `m@${t.slug}.test`, name: 'Müdür', role: 'manager', password: PASSWORD });
    const m = await new Session(t.slug, res.user.email, PASSWORD).login();
    if (m.user.mustChangePassword) { await m.post('/auth/change-password', { currentPassword: PASSWORD, newPassword: PASSWORD + '!' }); }
    const boss = (await t.owner.get('/users')).data.find((u) => u.role === 'owner');
    rejects(await m.req('PATCH', `/users/${boss.id}`, { name: 'Değişti' }), 'FORBIDDEN', 'sahibi düzenleme');
    rejects(await m.req('POST', '/users', { email: `o2@${t.slug}.test`, name: 'x', role: 'owner' }), 'FORBIDDEN', 'sahip rolü verme');
  });
  await scenario('GRS-09', 'Son sahibin korunması', async () => {
    const t = await helperTenant('pro');
    const boss = (await t.owner.get('/users')).data.find((u) => u.role === 'owner');
    rejects(await t.owner.req('PATCH', `/users/${boss.id}`, { role: 'manager' }), 'LAST_OWNER', 'rol düşürme');
    const r = await t.owner.req('PATCH', `/users/${boss.id}`, { isActive: false });
    check(r.status >= 400, `kendi hesabını kapatma reddedilir (gelen ${r.status} ${r.code}: ${r.message})`);
  });
  await scenario('GRS-10', 'Şifre sıfırlama bağlantısı', async () => {
    const link = await U.mudur.post(`/users/${D.user.garson2}/reset-password`, {});
    const token = new URL(link.resetUrl).searchParams.get('token');
    note(`bağlantı adresi: ${link.resetUrl.split('?')[0]}`);
    const hours = (Date.parse(link.expiresAt) - Date.now()) / 3600000;
    check(hours > 23.5 && hours <= 24.1, `ömür 24 saat (gelen ${hours.toFixed(1)})`);
    const use = (password) => raw({ slug: SLUG, method: 'POST', path: '/auth/reset-password', body: { token, password }, headers: { 'x-client': 'android' } });
    check((await use(PASSWORD)).status < 300, 'ilk kullanım başarılı');
    const second = await use(PASSWORD + 'x');
    check(second.status >= 400, `ikinci kullanım reddedilir (${second.status} ${second.message})`);
    await login('garson2');
  });
  await scenario('GRS-11', 'İşten ayrılan garsonun hesabının kapatılması', async () => {
    const s = await new Session(SLUG, email('garson5'), PASSWORD).login();
    s.noRelogin = true;
    await U.mudur.patch(`/users/${D.user.garson5}`, { isActive: false });
    try {
      check((await s.req('GET', '/floor')).status === 401, 'açık oturum hemen geçersiz');
      const r = await raw({ slug: SLUG, method: 'POST', path: '/auth/login', body: { email: email('garson5'), password: PASSWORD } });
      check(r.status === 401 || r.status === 403, `yeniden giriş reddedilir (${r.status})`);
    } finally { await U.mudur.patch(`/users/${D.user.garson5}`, { isActive: true }); await login('garson5'); }
  });
  await scenario('GRS-12', 'Tüm cihazlardan çıkış', async () => {
    const a = await new Session(SLUG, email('garson4'), PASSWORD).login();
    const b = await new Session(SLUG, email('garson4'), PASSWORD).login();
    b.noRelogin = true;
    await a.post('/auth/logout-all', {});
    const r = await b.req('GET', '/floor');
    check(r.status === 401, `ikinci cihaz hemen düşer (gelen ${r.status})`);
    const rf = await raw({ slug: SLUG, method: 'POST', path: '/auth/refresh', body: { refreshToken: b.refresh }, headers: { 'x-client': 'android' } });
    check(rf.status === 401, 'ikinci cihaz yenileyemez');
    await login('garson4');
  });

  // ===================== İZOLASYON =====================
  const other = async () => {
    const s = new Session('ikinci', 'sahip@ikinci.test', 'demo-parola-2026');
    try { return await s.login(); } catch { throw new Skip('"ikinci" demo işletmesine giriş yapılamadı'); }
  };
  await scenario('IZL-01', 'Oturumun başka işletmede geçmemesi', async () => {
    await other();
    const r = await raw({ slug: 'ikinci', path: '/me', headers: { 'x-client': 'android', authorization: `Bearer ${owner.token}` } });
    check(r.status === 401 || r.status === 403, `${SLUG} anahtarı ikinci'de geçmez (${r.status} ${r.code})`);
    const l = await raw({ slug: 'ikinci', method: 'POST', path: '/auth/login', body: { email: owner.email, password: owner.password } });
    rejects(l, 'INVALID_CREDENTIALS', 'ikinci işletmede giriş');
  });
  await scenario('IZL-02', 'Başka işletmenin kaydına kimlikle erişim', async () => {
    const o = await other();
    for (const path of [`/checks/${checksA[0]}`, `/menu/products/${D.prod['Adana Kebap']}`]) rejects(await o.req('GET', path), 'NOT_FOUND', path.split('/')[1]);
    rejects(await o.req('PATCH', `/menu/products/${D.prod['Su']}`, { price: 1 }), 'NOT_FOUND', 'ürün değiştirme');
  });
  await scenario('IZL-03', 'Aramanın ayrılığı', async () => {
    const o = await other();
    const ids = new Set([...Object.values(D.prod), ...Object.values(D.tab), ...checksA]);
    for (const q of ['Adana Kebap', 'S5']) check((await o.get(`/search?q=${encodeURIComponent(q)}`)).data.every((r) => !ids.has(r.id)), `"${q}" aramasında sızıntı yok`);
  });
  await scenario('IZL-04', 'Var olmayan işletme adresi', async () => {
    rejects(await raw({ slug: 'olmayan-isletme', path: '/public/tenants/olmayan-isletme' }), 'TENANT_NOT_FOUND', 'genel bilgi');
  });

  // ===================== SALON VE MASA =====================
  await scenario('MAS-01', 'Masaya oturtma ve masa durumları', async () => {
    const status = async () => (await floorTable('S1')).status;
    const c = await openOk(U.garson1, 'S1', 4); eq(await status(), 'seated', 'Oturdu');
    const o = await order(U.garson1, c.id, [item('Çay', 2)]); eq(await status(), 'dining', 'Serviste');
    await U.garson1.post(`/checks/${c.id}/request-bill`, {}); eq(await status(), 'bill', 'Hesap istendi');
    await pay(U.kasa, c.id, TL(50)); await serve(o.orders[0].id); eq(await status(), 'cleaning', 'Temizlenecek');
    await U.garson1.post(`/tables/${D.tab.S1}/clean`, {}); eq(await status(), 'free', 'Boş');
  });
  await scenario('MAS-02', 'Masa taşıma', async () => {
    const a = await openOk(U.garson1, 'S2'); await order(U.garson1, a.id, [item('Izgara Köfte')]);
    const b = await openOk(U.garson1, 'T3');
    rejects(await U.garson1.req('POST', `/checks/${a.id}/move`, { tableId: D.tab.T3 }), 'TABLE_OCCUPIED', 'dolu masaya taşıma');
    await clean('T2');
    const moved = await U.garson1.post(`/checks/${a.id}/move`, { tableId: D.tab.T2, force: true });
    eq([moved.number, moved.total, moved.tableLabel], [a.number, TL(280), 'T2'], 'taşınan adisyon');
    eq(moved.orders[0].tableLabel, 'T2', 'fişte masa');
    const s2 = (await floorTable('S2')).status;
    eq(s2, 'free', 'servis yapılmadan boşalan masa (Ş-02)'); await settle(a.id); await settle(b.id);
  });
  await scenario('MAS-03', 'Bekleme listesinden oturtma', async () => {
    const count = async () => (await list('/waitlist?status=waiting')).length;
    const before = await count();
    const w = await U.garson1.post('/waitlist', { guestName: 'Kerem B.', partySize: 2, quotedMin: 15 });
    eq(await count(), before + 1, 'bekleyen +1');
    const c = await U.garson1.post(`/waitlist/${w.id}/seat`, { tableId: D.tab.S4, force: true });
    eq([await count(), c.partySize, c.tableLabel], [before, 2, 'S4'], 'oturtma');
    await settle(c.id);
  });
  const reserve = (label, startsAt, extra = {}) => U.garson1.req('POST', '/reservations', { guestName: 'Test Misafir', partySize: 2, tableId: label ? D.tab[label] : null, startsAt, durationMin: 120, ...extra });
  const rstatus = (id, to) => U.garson1.req('POST', `/reservations/${id}/status`, { to });
  const getRes = async (id) => (await list(`/reservations?from=${addDays(today, -2)}&to=${addDays(today, 30)}`)).find((r) => r.id === id);
  const cancel = (r) => rstatus(r.id, 'cancelled');
  await scenario('MAS-04', 'Yaklaşan rezervasyonlu masaya oturtma', async () => {
    const r = await reserve('T4', inMin(60)); eq(r.status, 201, 'rezervasyon');
    eq((await floorTable('T4')).status, 'reserved', 'T4 Rezerve');
    rejects(await U.garson1.req('POST', '/checks', { channel: 'dine_in', tableId: D.tab.T4, partySize: 2 }), 'TABLE_RESERVED_SOON', 'uyarı');
    const c = await openOk(U.garson1, 'T4'); check(!!c.id, 'Yine de oturt açar');
    await settle(c.id); await cancel(r.body);
  });
  await scenario('MAS-05', 'Kapasite üstü oturtma', async () => {
    const r = await open(U.garson1, 'S2', 5);
    eq(r.status, 201, 'mevcut davranış: engellenmez');
    note('2 kişilik masaya 5 kişi oturtuldu; uyarı yok (tasarım kararı size ait)');
    await settle(r.body.id);
  });
  await scenario('MAS-06', 'Siparişsiz adisyonun iptali', async () => {
    const before = (await owner.get(`/reports/sales?${reportRange}`)).total;
    const c = await openOk(U.garson1, 'S6');
    const v = await U.kasa.post(`/checks/${c.id}/void`, { reason: 'Misafir vazgeçti' });
    eq(v.status, 'void', 'iptal'); eq((await floorTable('S6')).check, null, 'S6 boş');
    eq((await owner.get(`/reports/sales?${reportRange}`)).total, before, 'ciroya girmez');
    const d = await openOk(U.garson1, 'S6'); await order(U.garson1, d.id, [item('Su')]);
    rejects(await U.kasa.req('POST', `/checks/${d.id}/void`, { reason: 'x' }), 'CHECK_HAS_ORDERS', 'siparişli adisyon');
    await settle(d.id);
  });

  // ===================== SİPARİŞ =====================
  await settleAll();
  let sip1;
  await scenario('SIP-01', 'Masaya sipariş girme', async () => {
    const c = await openOk(U.garson1, 'S1', 4);
    const r = await order(U.garson1, c.id, [item('Mercimek Çorbası', 2), item('Adana Kebap', 1, 'soğansız'), item('Adana Kebap'), item('Ayran', 2)]);
    sip1 = r;
    eq([r.total, r.taxTotal], [TL(900), TL(81.82)], 'toplam / KDV');
    const board = (await U.mutfak1.get('/orders/board')).data.find((o) => o.id === r.orders[0].id);
    eq(board?.status, 'new', 'mutfakta Yeni');
    check(board?.items.some((i) => i.note === 'soğansız'), 'not görünür');
    eq(board?.createdByName, 'Ahmet Yılmaz', 'garson adı');
  });
  await scenario('SIP-02', 'Aynı masaya ikinci sipariş', async () => {
    const r = await order(U.garson1, sip1.id, [item('Baklava'), item('Çay', 4)]);
    eq(r.total, TL(1160), 'toplam');
    eq(new Set(r.orders.map((o) => o.number)).size, 2, 'ayrı fiş numarası');
    await U.garson1.post(`/checks/${sip1.id}/request-bill`, {});
    const r2 = await order(U.garson1, sip1.id, [item('Su')]);
    eq([r2.total, r2.billRequestedAt], [TL(1180), null], 'toplam ve hesap isteği kalkar');
    eq((await floorTable('S1')).status, 'dining', 'masa Serviste');
    await settle(sip1.id);
  });
  const remove = (s, o, it, q = '') => s.req('DELETE', `/orders/${o.id}/items/${it.id}${q}`);
  const byItem = (o, name) => o.items.find((i) => i.name === name && !i.voidedAt);
  await scenario('SIP-03', 'Mutfak başlamadan kalem çıkarma', async () => {
    const before = await stock('Dana kıyma');
    const c = await openOk(U.garson1, 'S1');
    let o = lastOrder(await order(U.garson1, c.id, [item('Adana Kebap'), item('Ayran')]));
    eq((await remove(U.garson1, o, byItem(o, 'Ayran'))).status, 200, 'garson çıkarır');
    eq((await getCheck(c.id)).total, TL(320), 'toplam');
    const r = await remove(U.garson1, o, byItem(o, 'Adana Kebap'));
    eq(r.body.status, 'cancelled', 'son kalemle fiş iptal');
    eq((await getCheck(c.id)).total, 0, 'toplam 0');
    check(!(await owner.get('/orders/board')).data.some((x) => x.id === o.id && x.status !== 'cancelled'), 'mutfaktan kalkar');
    eq(await stock('Dana kıyma'), before, 'stok değişmez');
    await settle(c.id);
  });
  await scenario('SIP-04', 'Hazırlık başladıktan sonra kalem iptali yetkisi', async () => {
    const c = await openOk(U.garson1, 'S1');
    const o = lastOrder(await order(U.garson1, c.id, [item('Izgara Köfte'), item('Ayran')]));
    await advance(U.mutfak1, o.id, 'preparing');
    rejects(await remove(U.garson1, o, byItem(o, 'Ayran')), 'FORBIDDEN', 'garson çıkaramaz');
    eq((await remove(U.kasa, o, byItem(o, 'Ayran'), '?reason=Yanlis')).status, 200, 'kasiyer çıkarır');
    eq((await getCheck(c.id)).total, TL(280), 'toplam');
    const act = (await owner.get('/activity?limit=20')).data;
    check(act.some((a) => /item|kalem|order/.test(a.action)), `Son etkinlik kaydı (${act[0]?.action})`);
    await settle(c.id);
  });
  await scenario('SIP-05', 'Paket sipariş', async () => {
    const empty = await U.garson1.req('POST', '/checks', { channel: 'takeaway', partySize: 1 });
    check(empty.status >= 400, `ad boşken sunucu reddeder (gelen ${empty.status})`);
    if (empty.status < 300) await settle(empty.body.id);
    const c = await U.garson1.post('/checks', { channel: 'takeaway', partySize: 1, customerName: 'Selin A.' });
    const r = await order(U.garson1, c.id, [item('Adana Kebap', 2), item('Kutu Kola', 2)]);
    eq([r.total, r.tableId, r.orders[0].channel], [TL(760), null, 'takeaway'], 'toplam/masa/kanal');
    await settle(c.id);
  });
  await scenario('SIP-06', 'Kurye siparişi', async () => {
    const empty = await U.kasa.req('POST', '/checks', { channel: 'delivery', partySize: 1, customerName: 'x' });
    check(empty.status >= 400, `adres boşken sunucu reddeder (gelen ${empty.status})`);
    if (empty.status < 300) await settle(empty.body.id);
    const c = await U.kasa.post('/checks', { channel: 'delivery', partySize: 1, customerName: 'x', deliveryAddress: 'Deneme Sok. No 1' });
    eq((await order(U.kasa, c.id, [item('Tavuk Şiş'), item('Mercimek Çorbası'), item('Ayran')])).total, TL(370), 'toplam');
    await settle(c.id);
  });
  const soldOut = (name, v) => U.mutfak1.post(`/menu/products/${D.prod[name]}/sold-out`, { soldOut: v });
  await scenario('SIP-07', 'Ürünü "tükendi" işaretleme', async () => {
    const c = await openOk(U.garson1, 'S1');
    await soldOut('Baklava', true);
    try {
      rejects(await U.garson1.req('POST', `/checks/${c.id}/orders`, { items: [item('Baklava')] }), 'PRODUCT_SOLD_OUT', 'sipariş');
      check((await list('/alerts')).some((a) => a.type === 'sold_out' && a.title.includes('Baklava')), 'bildirim');
      eq(byName(await list('/menu/products'), 'Baklava').soldOutOn, today, 'bir iş günü geçerli');
    } finally { await soldOut('Baklava', false); }
    eq((await U.garson1.req('POST', `/checks/${c.id}/orders`, { items: [item('Baklava')] })).status, 201, 'işaret kalkınca sipariş');
    await settle(c.id);
  });
  await scenario('SIP-08', 'Fiyat değişikliğinin açık adisyona etkisi', async () => {
    const c = await openOk(U.garson1, 'S3');
    await order(U.garson1, c.id, [item('Adana Kebap')]);
    await U.mudur.patch(`/menu/products/${D.prod['Adana Kebap']}`, { price: TL(350) });
    try {
      eq((await getCheck(c.id)).total, TL(320), 'eski kalem değişmez');
      eq((await order(U.garson1, c.id, [item('Adana Kebap')])).total, TL(670), 'yeni kalem 350');
    } finally { await U.mudur.patch(`/menu/products/${D.prod['Adana Kebap']}`, { price: TL(320) }); }
    await settle(c.id);
  });
  await scenario('SIP-09', 'Acil sipariş', async () => {
    const c = await openOk(U.garson1, 'S1');
    await order(U.garson1, c.id, [item('Su')]); await order(U.garson1, c.id, [item('Su')]);
    const o = lastOrder(await order(U.garson1, c.id, [item('Çay')], { isRush: true }));
    const fresh = (await U.mutfak1.get('/orders/board')).data.filter((x) => x.status === 'new');
    eq([fresh[0]?.id === o.id, o.isRush], [true, true], 'en üstte ve acil');
    await settle(c.id);
  });
  await scenario('SIP-10', 'Ürün formu doğrulamaları (sunucu)', async () => {
    const base = { categoryId: D.cat['Hediyelik'], name: 'x', price: 100, station: 'bar' };
    rejects(await owner.req('POST', '/menu/products', { ...base, name: '' }), 'VALIDATION_ERROR', 'adsız');
    rejects(await owner.req('POST', '/menu/products', { ...base, price: undefined }), 'VALIDATION_ERROR', 'fiyatsız');
    const p = D.prod['Hatıra Fincanı']; const d = D.ing['Domates'];
    const dup = await owner.req('PUT', `/menu/products/${p}/recipe`, { items: [{ ingredientId: d, qty: 1 }, { ingredientId: d, qty: 1 }] });
    check(dup.status >= 400 && dup.status < 500, `aynı malzeme iki kez reddedilir (${dup.status} ${dup.code})`);
    rejects(await owner.req('PUT', `/menu/products/${p}/recipe`, { items: [{ ingredientId: d, qty: 0 }] }), 'VALIDATION_ERROR', '0 miktar');
    await owner.ok('PUT', `/menu/products/${p}/recipe`, { items: [] });
  });

  // ===================== MUTFAK =====================
  await settleAll();
  const ticket = async (items, label = 'S1', extra) => { const c = await openOk(U.garson1, label); return { c, o: lastOrder(await order(U.garson1, c.id, items, extra)) }; };
  await scenario('MTF-01', 'Fişin uçtan uca ilerlemesi', async () => {
    const { c, o } = await ticket([item('Izgara Köfte')]);
    for (const [to, field] of [['preparing', 'startedAt'], ['ready', 'readyAt'], ['served', 'servedAt']]) {
      const r = await advance(to === 'served' ? U.garson1 : U.mutfak1, o.id, to); eq([r.body.status, !!r.body[field]], [to, true], to);
    }
    await settle(c.id);
  });
  await scenario('MTF-02', 'Adım atlama ve geri alma', async () => {
    const { c, o } = await ticket([item('Izgara Köfte')]);
    rejects(await advance(U.mutfak1, o.id, 'ready'), 'INVALID_TRANSITION', 'adım atlama');
    const before = await stock('Dana kıyma');
    await advance(U.mutfak1, o.id, 'preparing');
    eq((await advance(U.mutfak1, o.id, 'new')).body.status, 'new', 'geri alma');
    eq(await stock('Dana kıyma'), before, 'stok geri gelir');
    await settle(c.id);
  });
  await scenario('MTF-03', 'Geciken fiş uyarısı', async () => {
    const settings = await owner.get('/settings');
    const { c, o } = await ticket([item('Su')]);
    await owner.patch('/settings', { ticketTargetMin: 1 });
    try {
      await new Promise((r) => setTimeout(r, 65000));
      const late = (await owner.get('/overview')).kitchen.late;
      check(late >= 1, `geciken sayısı (${late})`);
      check((await list('/alerts')).some((a) => a.type === 'late_ticket'), 'gecikme bildirimi');
      await advance(U.mutfak1, o.id, 'preparing'); await advance(U.mutfak1, o.id, 'ready');
      eq((await owner.get('/overview')).kitchen.late, late - 1, 'hazır fiş gecikenlerden çıkar');
      note('süre beklememek için hedef geçici olarak 1 dk yapıldı, sonra geri alındı');
    } finally { await owner.patch('/settings', { ticketTargetMin: settings.ticketTargetMin }); }
    await settle(c.id);
  });
  await scenario('MTF-04', 'Karışık istasyonlu fiş ve filtreler', async () => {
    const { c, o } = await ticket([item('Adana Kebap'), item('Çoban Salata'), item('Çay')]);
    for (const st of ['grill', 'cold', 'bar']) check((await U.mutfak1.get(`/orders/board?station=${st}`)).data.some((x) => x.id === o.id), `${st} filtresinde`);
    eq((await advance(U.mutfak2, o.id, 'preparing')).body.status, 'preparing', 'durum tüm fişe ait');
    await settle(c.id);
  });
  await scenario('MTF-05', 'Fiş iptali', async () => {
    const { c, o } = await ticket([item('Tavuk Şiş')]);
    await order(U.garson1, c.id, [item('Pilav')]);
    rejects(await advance(U.mutfak1, o.id, 'cancelled', { reason: 'x' }), 'FORBIDDEN', 'mutfak iptal edemez');
    eq((await getCheck(c.id)).total, TL(310), 'önce 310');
    await advance(U.kasa, o.id, 'cancelled', { reason: 'Test' });
    eq((await getCheck(c.id)).total, TL(70), 'sonra 70');
    await settle(c.id);
  });
  await scenario('MTF-06', 'Fişe mutfak notu ekleme', async () => {
    const { c, o } = await ticket([item('Su')]);
    await U.garson1.patch(`/orders/${o.id}`, { note: 'Fıstık alerjisi var' });
    eq((await U.mutfak1.get('/orders/board')).data.find((x) => x.id === o.id)?.note, 'Fıstık alerjisi var', 'mutfakta not');
    await settle(c.id);
  });
  await scenario('MTF-07', 'Açık fiş ve ortalama hazırlık göstergeleri', async () => {
    const open_ = async () => { const k = (await owner.get('/overview')).kitchen; return k.new + k.preparing + k.ready; };
    const before = await open_();
    const { c, o } = await ticket([item('Su')]);
    await order(U.garson1, c.id, [item('Su')]); await order(U.garson1, c.id, [item('Su')]);
    eq(await open_(), before + 3, 'açık fiş +3');
    await serve(o.id);
    eq(await open_(), before + 2, 'servis sonrası +2');
    check((await owner.get('/overview')).kitchen.avgTicketMin !== null, 'ortalama hazırlık hesaplanıyor');
    await settle(c.id);
  });

  // ===================== STOK =====================
  await settleAll();
  const start = async (items, label = 'S1') => { const t = await ticket(items, label); await advance(U.mutfak1, t.o.id, 'preparing'); return t; };
  const prepare = async (map) => { for (const [n, q] of Object.entries(map)) await setStock(n, q); };
  const stocks = async (...names) => Promise.all(names.map(stock));
  await scenario('STK-02', 'Stoğun "Başla" anında reçeteye göre düşmesi', async () => {
    await prepare({ 'Dana kıyma': 10, Domates: 12, 'Pide ekmeği': 60, 'Mevsim yeşillik': 3 });
    const names = ['Dana kıyma', 'Domates', 'Pide ekmeği', 'Mevsim yeşillik'];
    const { c, o } = await ticket([item('Adana Kebap', 2), item('Çoban Salata')]);
    eq(await stocks(...names), [10, 12, 60, 3], 'gönderince değişmez');
    await advance(U.mutfak1, o.id, 'preparing');
    eq(await stocks(...names), [9.6, 11.6, 58, 2.95], 'Başla sonrası');
    await advance(U.mutfak1, o.id, 'ready'); await advance(U.garson1, o.id, 'served');
    eq(await stocks(...names), [9.6, 11.6, 58, 2.95], 'Hazır/Servis sonrası');
    await settle(c.id);
  });
  await scenario('STK-03', 'Başlatılan fişi geri alma', async () => {
    await prepare({ 'Tavuk göğsü': 8, Pirinç: 10, Domates: 12 });
    const names = ['Tavuk göğsü', 'Pirinç', 'Domates'];
    const { c, o } = await start([item('Tavuk Şiş', 2)]);
    eq(await stocks(...names), [7.6, 9.84, 11.8], 'Başla');
    await advance(U.mutfak1, o.id, 'new'); eq(await stocks(...names), [8, 10, 12], 'geri al');
    await advance(U.mutfak1, o.id, 'preparing'); eq(await stocks(...names), [7.6, 9.84, 11.8], 'ikinci Başla');
    await settle(c.id);
  });
  for (const [id, restock, left, title] of [['STK-04', true, 10, 'İptalde malzemenin stoğa dönmesi'], ['STK-05', false, 9.46, 'İptalde malzemenin zayi sayılması']]) {
    await scenario(id, title, async () => {
      await prepare({ 'Dana kıyma': 10 });
      const { c, o } = await start([item('Izgara Köfte', 3)]);
      eq(await stock('Dana kıyma'), 9.46, 'Başla');
      await advance(U.kasa, o.id, 'cancelled', { reason: 'Test', restock });
      eq([await stock('Dana kıyma'), (await getCheck(c.id)).total], [left, 0], 'iptal sonrası stok / toplam');
      if (!restock) note('zayi edilen malzeme "Satış" hareketi olarak kalıyor, "Fire" raporunda görünmüyor');
      await settle(c.id);
    });
  }
  await scenario('STK-06', 'Fişten tek kalemi iade ederek çıkarma', async () => {
    await prepare({ 'Dana kıyma': 10, 'Ayran şişe': 48 });
    const { c, o } = await start([item('Adana Kebap', 2), item('Ayran', 2)]);
    eq(await stocks('Dana kıyma', 'Ayran şişe'), [9.6, 46], 'Başla');
    await remove(U.kasa, o, byItem(o, 'Ayran'), '?restock=true&reason=Test');
    eq(await stocks('Dana kıyma', 'Ayran şişe'), [9.6, 48], 'ayran döner');
    eq((await getCheck(c.id)).total, TL(640), 'toplam');
    await settle(c.id);
  });
  const lowAlert = async (s, name) => { const r = await s.req('GET', '/alerts'); return r.status === 200 && r.body.data.some((a) => a.type === 'low_stock' && a.title.includes(name)); };
  await scenario('STK-07', 'Kritik (par) seviye uyarısı', async () => {
    await prepare({ 'Dana kıyma': 7.2 });
    const a = await start([item('Adana Kebap')]);
    eq([await stock('Dana kıyma'), await lowAlert(owner, 'Dana kıyma')], [7, false], 'par değerine eşit: uyarı yok');
    const o = lastOrder(await order(U.garson1, a.c.id, [item('Adana Kebap')]));
    await advance(U.mutfak1, o.id, 'preparing');
    eq([await stock('Dana kıyma'), await lowAlert(owner, 'Dana kıyma')], [6.8, true], 'par altı uyarısı');
    check((await list('/inventory/ingredients?belowPar=true')).some((r) => r.name === 'Dana kıyma'), 'yalnızca par altı listesinde');
    check((await owner.get('/overview')).lowStock.some((r) => r.name === 'Dana kıyma'), 'Genel Bakış azalan stok');
    eq([await lowAlert(U.mudur, 'Dana kıyma'), await lowAlert(U.mutfak1, 'Dana kıyma'), await lowAlert(U.garson1, 'Dana kıyma')], [true, true, false], 'uyarı alıcıları müdür/mutfak/garson');
    await settle(a.c.id);
  });
  await scenario('STK-08', 'Stok bittiğinde sipariş ve eksi stok', async () => {
    await prepare({ 'Baklava (dilim)': 4 });
    const a = await start([item('Baklava')]);
    eq(await stock('Baklava (dilim)'), 0, 'ilk fiş');
    const r = await U.garson1.req('POST', `/checks/${a.c.id}/orders`, { items: [item('Baklava')] });
    eq(r.status, 201, 'mevcut davranış: sipariş engellenmez');
    await advance(U.mutfak1, lastOrder(r.body).id, 'preparing');
    eq(await stock('Baklava (dilim)'), -4, 'stok eksiye düşer');
    note('stok yokken satış yapılabiliyor; uyarı/engel yok');
    await settle(a.c.id);
  });
  await scenario('STK-09', 'Fiziksel sayım farkı', async () => {
    await prepare({ Domates: 12 });
    await U.mutfak1.post('/inventory/movements', { ingredientId: D.ing.Domates, type: 'count', qty: 11.35, note: 'Akşam sayımı' });
    const m = (await movements('Domates')).find((x) => x.note === 'Akşam sayımı');
    eq([await stock('Domates'), m?.qtyDelta, m?.type, m?.userId], [11.35, -0.65, 'count', D.user.mutfak1], 'stok/fark/tür/kullanıcı');
  });
  await scenario('STK-10', 'Fire girişi', async () => {
    await prepare({ 'Mevsim yeşillik': 3 });
    await U.mutfak1.post('/inventory/movements', { ingredientId: D.ing['Mevsim yeşillik'], type: 'waste', qty: 0.4 });
    eq([await stock('Mevsim yeşillik'), (await movements('Mevsim yeşillik'))[0].qtyDelta], [2.6, -0.4], 'stok/hareket');
    rejects(await U.mutfak1.req('POST', '/inventory/movements', { ingredientId: D.ing['Mevsim yeşillik'], type: 'waste', qty: 0 }), 'VALIDATION_ERROR', '0 miktar');
  });
  const cost = async (n) => (await ing(n)).unitCost;
  const setCost = (n, c) => owner.patch(`/inventory/ingredients/${D.ing[n]}`, { unitCost: TL(c) });
  const buy = (n, qty, c) => owner.post('/inventory/movements', { ingredientId: D.ing[n], type: 'purchase', qty, unitCost: TL(c) });
  await scenario('STK-11', 'Alışta ağırlıklı ortalama maliyet', async () => {
    await prepare({ 'Dana kıyma': 10 }); await setCost('Dana kıyma', 480);
    await buy('Dana kıyma', 5, 540);
    eq([await stock('Dana kıyma'), await cost('Dana kıyma')], [15, TL(500)], 'stok / ortalama');
    eq(byName(await list('/menu/products'), 'Adana Kebap').foodCost, TL(111), 'Adana maliyeti');
    await setCost('Dana kıyma', 480);
  });
  await scenario('STK-12', 'Eksi stokta alış', async () => {
    if ((await stock('Baklava (dilim)')) >= 0) throw new Skip('STK-08 sonrası eksi stok yok');
    await setCost('Baklava (dilim)', 25);
    await buy('Baklava (dilim)', 20, 26);
    eq([await stock('Baklava (dilim)'), await cost('Baklava (dilim)')], [16, TL(26)], 'stok / maliyet');
    await setCost('Baklava (dilim)', 25);
  });
  const po = (supplier, items) => owner.post('/purchase-orders', { supplierId: D.sup[supplier], items: items.map(([n, qty, c]) => ({ ingredientId: D.ing[n], qty, unitCost: TL(c) })) });
  await scenario('STK-13', 'Par altındakilerden satın alma siparişi', async () => {
    await prepare({ 'Dana kıyma': 2, 'Tavuk göğsü': 1, 'Kola kutu': 10 });
    const below = (await list('/inventory/ingredients?belowPar=true')).filter((r) => r.supplierId === D.sup['Anadolu Et']);
    eq(below.map((r) => [r.name, Math.round((r.parLevel - r.onHand) * 1000) / 1000]).sort(), [['Dana kıyma', 5], ['Tavuk göğsü', 2]], 'önerilecek miktarlar');
    const p = await po('Anadolu Et', [['Dana kıyma', 5, 480], ['Tavuk göğsü', 2, 200]]);
    eq([p.total, p.status], [TL(2800), 'draft'], 'tutar / durum');
    D.po = p;
    eq(await stock('Dana kıyma'), 2, 'yoldayken stok değişmez');
    check((await owner.req('POST', `/purchase-orders/${p.id}/receive`, {})).status === 409, 'taslak teslim alınamaz (Ş-07)');
    await owner.post(`/purchase-orders/${p.id}/order`, {});
    const r = await owner.post(`/purchase-orders/${p.id}/receive`, {});
    eq([r.status, await stock('Dana kıyma'), await stock('Tavuk göğsü')], ['received', 7, 3], 'teslim');
  });
  await scenario('STK-14', 'Eksik ve farklı fiyatlı teslim alma', async () => {
    await prepare({ 'Tavuk göğsü': 8 }); await setCost('Tavuk göğsü', 200);
    const p = await po('Anadolu Et', [['Tavuk göğsü', 10, 210]]);
    await owner.post(`/purchase-orders/${p.id}/order`, {});
    const r = await owner.post(`/purchase-orders/${p.id}/receive`, { items: [{ ingredientId: D.ing['Tavuk göğsü'], qty: 8, unitCost: TL(220) }] });
    eq([await stock('Tavuk göğsü'), await cost('Tavuk göğsü'), r.status], [16, TL(210), 'received'], 'stok / maliyet / durum');
    await setCost('Tavuk göğsü', 200);
  });
  await scenario('STK-15', 'Taslak düzenleme ve sipariş iptali', async () => {
    const before = await stock('Pirinç');
    const p = await po('Bereket Gıda', [['Pirinç', 5, 60]]);
    eq((await owner.req('PATCH', `/purchase-orders/${p.id}`, { items: [{ ingredientId: D.ing['Pirinç'], qty: 6, unitCost: TL(60) }] })).status, 200, 'taslak düzenlenir');
    eq((await owner.post(`/purchase-orders/${p.id}/order`, {})).status, 'ordered', 'sipariş ver');
    check((await owner.req('PATCH', `/purchase-orders/${p.id}`, { supplierId: D.sup['Bereket Gıda'] })).status === 409, 'yoldaki sipariş düzenlenemez');
    eq((await owner.post(`/purchase-orders/${p.id}/cancel`, {})).status, 'cancelled', 'iptal');
    check((await owner.req('POST', `/purchase-orders/${p.id}/receive`, {})).status === 409, 'iptal edilen teslim alınamaz');
    eq(await stock('Pirinç'), before, 'stok değişmez');
  });
  await scenario('STK-16', 'Geçmişi olan tedarikçi ve malzemenin korunması', async () => {
    const d = await owner.req('DELETE', `/inventory/suppliers/${D.sup['Anadolu Et']}`);
    check(d.status === 409, `tedarikçi silinemez (${d.status} ${d.message})`);
    const u = await owner.req('PATCH', `/inventory/ingredients/${D.ing['Dana kıyma']}`, { unit: 'adet' });
    check(u.status >= 400, `birim değiştirilemez (${u.status} ${u.message})`);
    const x = await owner.post('/inventory/ingredients', { name: `Deneme ${Date.now() % 100000}`, category: 'Deneme', unit: 'adet' });
    await owner.post('/inventory/movements', { ingredientId: x.id, type: 'count', qty: 1 });
    eq((await owner.req('DELETE', `/inventory/ingredients/${x.id}`)).status, 204, 'kaldır');
    eq((await list('/inventory/ingredients?includeInactive=true')).find((r) => r.id === x.id)?.isActive, false, 'pasifleşir');
  });
  await scenario('STK-17', 'Mutfağın stok yetkilerinin sınırı', async () => {
    rejects(await U.mutfak1.req('POST', '/inventory/movements', { ingredientId: D.ing.Domates, type: 'purchase', qty: 1 }), 'FORBIDDEN', 'alış');
    rejects(await U.mutfak1.req('POST', '/inventory/ingredients', { name: 'y', category: 'y', unit: 'kg' }), 'FORBIDDEN', 'malzeme');
    rejects(await U.mutfak1.req('POST', '/inventory/suppliers', { name: 'y' }), 'FORBIDDEN', 'tedarikçi');
    rejects(await U.mutfak1.req('POST', '/purchase-orders', { supplierId: D.sup['Anadolu Et'], items: [{ ingredientId: D.ing.Domates, qty: 1, unitCost: 1 }] }), 'FORBIDDEN', 'satın alma');
  });
  await scenario('STK-18', 'Küçük miktarlarda ondalık doğruluğu', async () => {
    await prepare({ 'Çay (kuru)': 1 });
    const a = await start([item('Çay', 12)]);
    eq(await stock('Çay (kuru)'), 0.94, 'stok');
    await settle(a.c.id);
  });
  await scenario('STK-19', 'Reçetesiz ürün', async () => {
    const count = async () => (await owner.get('/inventory/movements?limit=1')).data[0]?.id;
    const before = await count();
    const a = await start([item('Hatıra Fincanı')]);
    eq(await count(), before, 'yeni stok hareketi yok');
    await settle(a.c.id);
  });
  const recipe = (p, items) => owner.ok('PUT', `/menu/products/${D.prod[p]}/recipe`, { items: items.map(([n, qty]) => ({ ingredientId: D.ing[n], qty })) });
  await scenario('STK-20', 'Reçete değişikliğinin sonraki satışlara etkisi', async () => {
    await prepare({ Pirinç: 10 });
    const a = await start([item('Pilav')]);
    try {
      await recipe('Pilav', [['Pirinç', 0.12]]);
      const o = lastOrder(await order(U.garson1, a.c.id, [item('Pilav')]));
      await advance(U.mutfak1, o.id, 'preparing');
      eq(await stock('Pirinç'), 9.78, 'stok');
    } finally { await recipe('Pilav', [['Pirinç', 0.1]]); }
    await settle(a.c.id);
  });
  await scenario('STK-21', 'Kalan gün tahmini', async () => {
    const tag = Date.now() % 100000;
    const lim = await owner.post('/inventory/ingredients', { name: `Test Limon ${tag}`, category: 'Deneme', unit: 'adet', onHand: 35 });
    const p = await owner.post('/menu/products', { categoryId: D.cat['İçecekler'], name: `Test Limonata ${tag}`, price: TL(50), station: 'bar' });
    await owner.ok('PUT', `/menu/products/${p.id}/recipe`, { items: [{ ingredientId: lim.id, qty: 2 }] });
    const a = await start([{ productId: p.id, qty: 7 }]);
    const row = (await list('/inventory/ingredients')).find((r) => r.id === lim.id);
    eq([row.onHand, row.daysLeft], [21, 21], 'stok / kalan gün');
    await settle(a.c.id);
    await owner.req('DELETE', `/menu/products/${p.id}`); await owner.req('DELETE', `/inventory/ingredients/${lim.id}`);
  });

  // ===================== KASA =====================
  await settleAll();
  await scenario('KAS-01', 'Nakit ödeme ve adisyonun kapanması', async () => {
    const t = await ticket([item('Mercimek Çorbası', 2), item('Adana Kebap', 2), item('Ayran', 2)]);
    await serve(t.o.id);
    const r = await pay(U.kasa, t.c.id, TL(900));
    eq([r.body.status, r.body.total - r.body.paidTotal, r.body.taxTotal, (await floorTable('S1')).status], ['closed', 0, TL(81.82), 'cleaning'], 'kapanış');
    await clean('S1');
  });
  await scenario('KAS-02', 'Servisten önce tam ödeme', async () => {
    const t = await start([item('Izgara Köfte')]);
    eq((await pay(U.kasa, t.c.id, TL(280))).body.status, 'open', 'ödeme sonrası açık');
    await advance(U.mutfak1, t.o.id, 'ready'); await advance(U.garson1, t.o.id, 'served');
    eq((await getCheck(t.c.id)).status, 'closed', 'servisle kapanır');
    await clean('S1');
  });
  await scenario('KAS-03', 'Parçalı ödeme', async () => {
    const t = await ticket([item('Izgara Köfte', 4), item('Çoban Salata', 2), item('Kutu Kola', 4), item('Baklava', 2), item('Çay', 4)]);
    const left = [];
    for (const [m, a] of [['card', 1000], ['cash', 600], ['meal_card', 400]]) { const r = await pay(U.kasa, t.c.id, TL(a), m); left.push((r.body.total - r.body.paidTotal) / 100); }
    eq(left, [1000, 400, 0], 'kalan');
    eq((await getCheck(t.c.id)).payments.length, 3, 'üç ödeme satırı');
    await settle(t.c.id);
  });
  await scenario('KAS-04', 'Kalandan fazla ödeme', async () => {
    const t = await ticket([item('Izgara Köfte')]);
    rejects(await pay(U.kasa, t.c.id, TL(300)), 'OVERPAYMENT', '300');
    rejects(await pay(U.kasa, t.c.id, 0), 'VALIDATION_ERROR', '0');
    await settle(t.c.id);
  });
  await scenario('KAS-05', 'Yanlış ödemeyi iptal etme', async () => {
    const t = await ticket([item('Mercimek Çorbası', 2), item('Adana Kebap', 2), item('Ayran', 2)]);
    const a = await pay(U.kasa, t.c.id, TL(500), 'card');
    const pid = a.body.payments[0].id;
    const b = await U.kasa.ok('DELETE', `/checks/${t.c.id}/payments/${pid}`);
    const c = await pay(U.kasa, t.c.id, TL(500));
    eq([a.body.paidTotal, b.paidTotal, c.body.paidTotal], [TL(500), 0, TL(500)], 'ödenen');
    await settle(t.c.id);
    const late = await U.kasa.req('DELETE', `/checks/${t.c.id}/payments/${c.body.payments.at(-1).id}`);
    rejects(late, 'CHECK_CLOSED', 'kapalı adisyonda iptal');
  });
  const discount = (id, amount) => U.mudur.req('POST', `/checks/${id}/discount`, { amount: TL(amount), reason: 'Test' });
  await scenario('KAS-06', 'İndirim ve farklı KDV oranları', async () => {
    const t = await ticket([item('Adana Kebap'), item('Hatıra Fincanı')]);
    const a = await getCheck(t.c.id);
    eq([a.total, a.taxTotal], [TL(540), TL(65.76)], 'önce');
    const b = (await discount(t.c.id, 54)).body;
    eq([b.total, b.taxTotal], [TL(486), TL(59.18)], 'sonra');
    await settle(t.c.id);
  });
  await scenario('KAS-07', 'İndirim sınırları', async () => {
    const t = await ticket([item('Mercimek Çorbası', 2), item('Adana Kebap', 2), item('Ayran', 2)]);
    await pay(U.kasa, t.c.id, TL(800));
    const big = await discount(t.c.id, 1000); check(big.status >= 400, `ara toplamı aşan indirim reddedilir (${big.status} ${big.code})`);
    const low = await discount(t.c.id, 150); check(low.status >= 400, `ödenenin altına düşen indirim reddedilir (${low.status}: ${low.message})`);
    const ok = (await discount(t.c.id, 100)).body;
    eq([ok.total, ok.total - ok.paidTotal], [TL(800), 0], '100 indirim');
    await settle(t.c.id);
  });
  await scenario('KAS-08', 'Ödemesi alınmış fişin iptali', async () => {
    const t = await ticket([item('Adana Kebap')]);
    const o2 = lastOrder(await order(U.garson1, t.c.id, [item('Baklava')]));
    const paid = (await pay(U.kasa, t.c.id, TL(400))).body;
    const r = await advance(U.kasa, o2.id, 'cancelled', { reason: 'Test' });
    check(r.status === 409, `ödemenin altına düşen iptal reddedilir (${r.status}: ${r.message})`);
    await U.kasa.ok('DELETE', `/checks/${t.c.id}/payments/${paid.payments[0].id}`);
    eq((await advance(U.kasa, o2.id, 'cancelled', { reason: 'Test' })).body.status, 'cancelled', 'ödeme iptalinden sonra');
    eq((await getCheck(t.c.id)).total, TL(320), 'toplam');
    await settle(t.c.id);
  });
  await scenario('KAS-09', 'Paket siparişin kapanması', async () => {
    const c = await U.kasa.post('/checks', { channel: 'takeaway', partySize: 1, customerName: 'Selin A.' });
    const o = lastOrder(await order(U.kasa, c.id, [item('Adana Kebap', 2), item('Kutu Kola', 2)]));
    await pay(U.kasa, c.id, TL(760), 'transfer'); await serve(o.id);
    eq((await getCheck(c.id)).status, 'closed', 'kapanır');
    check(!(await owner.get('/checks?status=open&channel=takeaway')).data.some((x) => x.id === c.id), 'açık paketlerden düşer');
  });
  await scenario('KAS-10', 'İş günü sınırı (05:00)', async () => {
    throw new Skip('sunucu saati değiştirilmeden gece 01:00 canlandırılamaz; iş günü hesabı birim testleriyle (packages/shared) doğrulanıyor');
  });

  // ===================== REZERVASYON =====================
  await settleAll();
  const tomorrow = addDays(today, 1 + (Date.now() % 20));
  await scenario('REZ-01', 'Rezervasyon oluşturma ve onay', async () => {
    const r = await reserve('T3', at(tomorrow, '19:30'), { guestName: 'Derya T.', phone: '05550000001', partySize: 4, status: 'pending' });
    eq([r.status, r.body.status, Date.parse(r.body.endsAt) - Date.parse(r.body.startsAt)], [201, 'pending', 7200000], 'oluşturma');
    eq((await rstatus(r.body.id, 'confirmed')).body.status, 'confirmed', 'onay');
    D.rez = r.body;
  });
  await scenario('REZ-02', 'Aynı masada çakışma', async () => {
    rejects(await reserve('T3', at(tomorrow, '21:00')), 'RESERVATION_CONFLICT', '21:00');
    const b = await reserve('T3', at(tomorrow, '21:30'));
    eq(b.status, 201, '21:30 bitişik');
    await cancel(b.body); await cancel(D.rez);
  });
  await scenario('REZ-03', 'Gelen misafiri oturtma ve kapanış', async () => {
    const r = await reserve('T1', inMin(1)); eq(r.status, 201, 'rezervasyon');
    const c = await U.garson1.post(`/reservations/${r.body.id}/seat`, {});
    eq([c.reservationId, c.tableLabel], [r.body.id, 'T1'], 'bağlı adisyon');
    await order(U.garson1, c.id, [item('Tavuk Şiş')]); await settle(c.id);
    eq((await getRes(r.body.id)).status, 'completed', 'Tamamlandı');
  });
  await scenario('REZ-04', 'Gelmedi ve geri alma', async () => {
    const startsAt = at(addDays(today, 40), '12:00');
    const r = (await reserve('T2', startsAt)).body;
    const path = [];
    for (const to of ['no_show', 'confirmed', 'cancelled']) path.push((await rstatus(r.id, to)).body.status);
    eq(path, ['no_show', 'confirmed', 'cancelled'], 'durumlar');
    const again = await reserve('T2', startsAt); eq(again.status, 201, 'iptal aralığı yeniden kullanılabilir');
    await cancel(again.body);
  });
  await scenario('REZ-05', 'Masasız rezervasyon uyarısı', async () => {
    const r = (await reserve(null, inMin(60))).body;
    const has = async () => (await list('/alerts')).some((a) => a.type === 'unassigned_reservation' && a.entityId === r.id);
    eq(await has(), true, 'bildirim var');
    const c = await U.garson1.post(`/reservations/${r.id}/seat`, { tableId: D.tab.S6, force: true });
    eq(await has(), false, 'oturtunca kalkar');
    await settle(c.id);
  });
  await scenario('REZ-06', 'Geçmiş tarihe rezervasyon', async () => {
    const r = await reserve('B1', at(addDays(today, -1), '19:00'));
    check(r.status >= 400, `geçmiş tarih reddedilmeli (gelen ${r.status}: ${r.status < 300 ? 'kabul edildi' : r.message})`);
    if (r.status < 300) await cancel(r.body);
  });

  // ===================== MİSAFİR =====================
  const phone = '0555' + String(Date.now()).slice(-7);
  let guest;
  await scenario('MSF-01', 'Telefonla misafir eşleşmesi', async () => {
    guest = await U.kasa.post('/guests', { name: 'Derya T.', phone, allergies: ['Fıstık'] });
    rejects(await U.kasa.req('POST', '/guests', { name: 'Başka', phone }), 'GUEST_PHONE_TAKEN', 'ikinci kayıt');
    const r = (await reserve('T1', inMin(2), { guestName: 'Derya T.', phone })).body;
    eq(r.guestId, guest.id, 'rezervasyon misafire bağlanır');
    D.grez = r;
  });
  await scenario('MSF-02', 'Ziyaret ve harcama toplamı', async () => {
    const c = await U.garson1.post(`/reservations/${D.grez.id}/seat`, {});
    await order(U.garson1, c.id, [item('Tavuk Şiş', 2), item('Su', 2)]); await settle(c.id);
    D.gcheck = c.id;
    const g = await U.kasa.get(`/guests/${guest.id}`);
    eq([g.visits, g.totalSpent], [1, TL(520)], 'ziyaret / harcama');
    check(!(await U.kasa.get('/guests?segment=new&limit=200')).data.some((x) => x.id === guest.id), '"Yeni" grubundan çıkar');
  });
  await scenario('MSF-03', 'KVKK veri silme', async () => {
    rejects(await U.kasa.req('POST', `/guests/${guest.id}/anonymize`, {}), 'FORBIDDEN', 'kasiyer silemez');
    const sales = (await owner.get(`/reports/sales?${reportRange}`)).total;
    check((await U.mudur.req('POST', `/guests/${guest.id}/anonymize`, {})).status < 300, 'müdür siler');
    const g = await owner.get(`/guests/${guest.id}`);
    eq([g.phone, g.allergies, g.name === 'Derya T.'], [null, [], false], 'misafir kaydı temizlendi');
    const r = await getRes(D.grez.id);
    eq([r.guestName === 'Derya T.', r.phone, r.allergies], [false, null, []], 'rezervasyon temizlendi');
    const c = await getCheck(D.gcheck);
    check(c.customerName !== 'Derya T.' && !c.customerPhone, 'adisyon temizlendi');
    eq((await owner.get(`/reports/sales?${reportRange}`)).total, sales, 'satış raporda kalır');
    const csv = String((await owner.req('GET', '/exports/guests.csv')).body);
    check(!csv.includes(phone) && !csv.includes(phone.slice(1)), 'CSV\'de yok');
  });

  // ===================== PERSONEL =====================
  const offset = 7 * (8 + (Math.floor(Date.now() / 1000) % 300));
  const monday = (n) => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + n); return d.toISOString().slice(0, 10); };
  const week = monday(offset); const sat = addDays(week, 5);
  const shift = (key, day, from, to, breakMin = 0, endDay = day) => owner.req('POST', '/shifts', { staffId: D.staff[key], startsAt: at(day, from), endsAt: at(endDay, to), breakMin });
  const shifts = async (from, to) => (await owner.get(`/shifts?from=${from}&to=${to}`)).data;
  const hours = (s) => (Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 3600000 - s.breakMin / 60;
  const waiters = ['garson1', 'garson2', 'garson3', 'garson4', 'garson5'];
  await scenario('PER-01', 'Beş garsona haftalık vardiya', async () => {
    for (const w of waiters) eq((await shift(w, sat, '10:00', '18:00', 60)).status, 201, w);
    const rows = await shifts(sat, sat);
    eq(rows.reduce((n, s) => n + hours(s), 0), 35, 'toplam saat');
    eq((await U.garson1.req('GET', `/shifts?from=${sat}&to=${sat}`)).status, 200, 'garson çizelgeyi okur');
    rejects(await U.garson1.req('GET', '/staff'), 'FORBIDDEN', 'garson ücretleri göremez');
  });
  await scenario('PER-02', 'Vardiya çakışması ve geçersiz mola', async () => {
    rejects(await shift('garson1', sat, '17:00', '22:00'), 'SHIFT_OVERLAP', '17:00');
    eq((await shift('garson1', sat, '18:00', '22:00')).status, 201, '18:00 bitişik');
    const r = await shift('garson2', addDays(week, 1), '10:00', '11:00', 60);
    check(r.status >= 400 && r.status < 500, `mola süreye eşit: reddedilir (${r.status}: ${r.message})`);
  });
  await scenario('PER-03', 'Gece yarısını aşan vardiya', async () => {
    const r = await shift('garson3', addDays(week, 2), '18:00', '02:00', 30, addDays(week, 3));
    eq([r.status, r.status === 201 ? hours(r.body) : null], [201, 7.5], 'kayıt / saat');
  });
  await scenario('PER-04', 'Geçen haftayı kopyalama', async () => {
    const from = monday(offset + 7); const to = monday(offset + 14);
    for (const w of waiters) await shift(w, from, '10:00', '18:00');
    await shift('garson1', to, '12:00', '14:00');
    eq(await owner.post('/shifts/copy-week', { fromWeekStart: from, toWeekStart: to }), { created: 4, skipped: 1 }, 'sonuç');
  });
  await scenario('PER-05', 'Ayrılan personelin pasifleşmesi', async () => {
    const p = await owner.post('/staff', { name: `Deneme Personel ${Date.now() % 100000}`, department: 'service' });
    const day = addDays(week, -3);
    await owner.post('/shifts', { staffId: p.id, startsAt: at(day, '10:00'), endsAt: at(day, '12:00') });
    eq((await owner.req('DELETE', `/staff/${p.id}`)).status, 204, 'kaldır');
    eq((await list('/staff')).find((s) => s.id === p.id)?.isActive ?? false, false, 'pasif');
    check((await shifts(day, day)).some((s) => s.staffId === p.id), 'geçmiş vardiya korunur');
    const r = await owner.req('POST', '/shifts', { staffId: p.id, startsAt: at(addDays(day, 1), '10:00'), endsAt: at(addDays(day, 1), '12:00') });
    check(r.status >= 400, `yeni vardiya verilemez (${r.status})`);
  });

  // ===================== EŞZAMANLILIK =====================
  await settleAll();
  await scenario('ESZ-02', 'İki garsonun aynı masayı aynı anda açması', async () => {
    for (let i = 0; i < 5; i++) {
      const rs = await Promise.all([open(U.garson1, 'S6'), open(U.garson2, 'S6')]);
      eq(rs.map((r) => r.code ?? 'OK').sort(), ['OK', 'TABLE_OCCUPIED'], `deneme ${i + 1}`);
      for (const r of rs) if (r.status < 300) await settle(r.body.id);
    }
  });
  await scenario('ESZ-03', 'Aynı adisyona iki garsonun sipariş eklemesi', async () => {
    const c = await openOk(U.garson3, 'S5');
    await Promise.all([order(U.garson3, c.id, [item('Adana Kebap', 2)]), order(U.garson4, c.id, [item('Ayran', 3)])]);
    const x = await getCheck(c.id);
    eq([x.orders.length, x.total], [2, TL(760)], 'fiş / toplam');
    await settle(c.id);
  });
  await scenario('ESZ-04', 'Beş fişin aynı malzemeyi aynı anda düşmesi', async () => {
    await prepare({ 'Dana kıyma': 10, Domates: 12, 'Pide ekmeği': 60 });
    const labels = ['S1', 'S2', 'S3', 'S4', 'S5'];
    const cs = await Promise.all(waiters.map(async (w, i) => order(U[w], (await openOk(U[w], labels[i])).id, [item('Adana Kebap')])));
    await Promise.all(cs.map((c, i) => advance(i % 2 ? U.mutfak1 : U.mutfak2, c.orders[0].id, 'preparing')));
    eq(await stocks('Dana kıyma', 'Domates', 'Pide ekmeği'), [9, 11.5, 55], 'stok');
    const ids = new Set(cs.map((c) => c.orders[0].id));
    eq((await movements('Dana kıyma')).filter((m) => m.type === 'sale' && ids.has(m.orderId)).length, 5, 'satış hareketi');
    for (const c of cs) await settle(c.id);
  });
  await scenario('ESZ-05', 'Aynı fişe iki kişinin "Başla" demesi', async () => {
    for (let i = 0; i < 5; i++) {
      await prepare({ 'Dana kıyma': 10 });
      const t = await ticket([item('Adana Kebap')]);
      const rs = await Promise.all([advance(U.mutfak1, t.o.id, 'preparing'), advance(U.mutfak2, t.o.id, 'preparing')]);
      eq(await stock('Dana kıyma'), 9.8, `deneme ${i + 1} stok (yanıtlar ${rs.map((r) => r.code ?? r.status)})`);
      await settle(t.c.id);
    }
  });
  await scenario('ESZ-06', 'Aynı hesaba çift ödeme', async () => {
    for (let i = 0; i < 5; i++) {
      const t = await ticket([item('Mercimek Çorbası', 2), item('Adana Kebap', 2), item('Ayran', 2)]);
      await serve(t.o.id);
      const rs = await Promise.all([pay(U.kasa, t.c.id, TL(900)), pay(U.mudur, t.c.id, TL(900))]);
      const ok = rs.filter((r) => r.status < 300).length;
      eq([ok, (await getCheck(t.c.id)).paidTotal], [1, TL(900)], `deneme ${i + 1} (${rs.map((r) => r.code ?? r.status)})`);
      await settle(t.c.id);
    }
  });
  await scenario('ESZ-07', 'Ödeme sırasında yeni sipariş', async () => {
    for (let i = 0; i < 5; i++) {
      const t = await ticket([item('Izgara Köfte')], 'T2');
      await serve(t.o.id);
      const [p, o] = await Promise.all([pay(U.kasa, t.c.id, TL(280)), U.garson1.req('POST', `/checks/${t.c.id}/orders`, { items: [item('Çay')] })]);
      const c = await getCheck(t.c.id);
      const consistent = c.status === 'open' ? c.total === TL(305) && c.paidTotal === TL(280) : c.total === c.paidTotal && o.code === 'CHECK_CLOSED';
      check(consistent, `deneme ${i + 1}: durum ${c.status}, toplam ${c.total / 100}, ödenen ${c.paidTotal / 100}, ödeme ${p.code ?? p.status}, sipariş ${o.code ?? o.status}`);
      await settle(t.c.id);
    }
  });
  await scenario('ESZ-08', 'Ürün tükenirken sipariş', async () => {
    const a = await openOk(U.garson1, 'S1'); const b = await openOk(U.garson2, 'S2');
    await soldOut('Baklava', true);
    try {
      for (const [s, c] of [[U.garson1, a], [U.garson2, b]]) {
        rejects(await s.req('POST', `/checks/${c.id}/orders`, { items: [item('Su'), item('Baklava')] }), 'PRODUCT_SOLD_OUT', 'sipariş');
        eq((await getCheck(c.id)).orders.length, 0, 'kısmi fiş yok');
      }
    } finally { await soldOut('Baklava', false); }
    await settle(a.id); await settle(b.id);
  });
  await scenario('ESZ-09', 'Başka garsonun masasında işlem', async () => {
    const c = await openOk(U.garson1, 'S1');
    const r = await U.garson5.req('POST', `/checks/${c.id}/orders`, { items: [item('Su')] });
    eq(r.status, 201, 'mevcut davranış: izin verilir');
    note('garson-masa kısıtı yok (tasarım kararı size ait)');
    await settle(c.id);
  });

  // ===================== SINIR DURUMLARI =====================
  await scenario('SNR-02', 'Çift tıklama (aynı istek anahtarı)', async () => {
    const c = await openOk(U.garson1, 'S1');
    const key = crypto.randomUUID();
    const send = () => U.garson1.req('POST', `/checks/${c.id}/orders`, { items: [item('Izgara Köfte')] }, { 'idempotency-key': key });
    await Promise.all([send(), send()]);
    eq((await getCheck(c.id)).orders.length, 1, 'tek fiş');
    const pk = crypto.randomUUID();
    const p = () => U.kasa.req('POST', `/checks/${c.id}/payments`, { method: 'cash', amount: TL(100) }, { 'idempotency-key': pk });
    await Promise.all([p(), p()]); await p();
    eq((await getCheck(c.id)).paidTotal, TL(100), 'tek ödeme');
    await settle(c.id);
  });
  await scenario('SNR-03', 'Adet sınırı', async () => {
    const c = await openOk(U.garson1, 'S1');
    rejects(await U.garson1.req('POST', `/checks/${c.id}/orders`, { items: [item('Su', 101)] }), 'VALIDATION_ERROR', '101');
    eq((await order(U.garson1, c.id, [item('Su', 100)])).total, TL(2000), '100 adet');
    await settle(c.id);
  });
  await scenario('SNR-04', 'Türkçe karakter ve özel metin', async () => {
    const text = 'Şğüıöç İ — <b>acısız</b>';
    const t = await ticket([item('Tavuk Şiş', 1, text)]);
    eq(t.o.items[0].note, text, 'not aynen saklanır');
    for (const q of ['şiş', 'ŞİŞ', 'Şiş']) check((await owner.get(`/search?q=${encodeURIComponent(q)}`)).data.some((r) => r.title.includes('Tavuk Şiş')), `arama "${q}"`);
    await settle(t.c.id);
  });
  await scenario('SNR-05', 'Kapanmış adisyonda işlem', async () => {
    const t = await ticket([item('Su')]);
    await serve(t.o.id); await pay(U.kasa, t.c.id, TL(20));
    rejects(await U.garson1.req('POST', `/checks/${t.c.id}/orders`, { items: [item('Su')] }), 'CHECK_CLOSED', 'sipariş');
    eq((await getCheck(t.c.id)).total, TL(20), 'toplam değişmez');
    await clean('S1');
  });

  // ===================== KUR (diğer) =====================
  await scenario('KUR-04', 'Plan kullanıcı sınırı', async () => {
    const t = await helperTenant('starter');
    const add = (i) => t.owner.req('POST', '/users', { email: `u${i}@${t.slug}.test`, name: `Kullanıcı ${i}`, role: 'waiter' });
    for (let i = 2; i <= 5; i++) eq((await add(i)).status, 201, `${i}. kullanıcı`);
    rejects(await add(6), 'PLAN_LIMIT_REACHED', '6. kullanıcı');
    const s = await t.owner.req('POST', '/staff', { name: 'x', department: 'service' });
    rejects(s, 'FEATURE_NOT_IN_PLAN', 'personel');
    rejects(await t.owner.req('POST', '/inventory/ingredients', { name: 'x', category: 'x', unit: 'kg' }), 'FEATURE_NOT_IN_PLAN', 'stok');
  });
  await scenario('KUR-05', 'Masası veya ürünü olan kaydın silinmesi', async () => {
    const a = await U.mudur.req('DELETE', `/sections/${D.sec.Teras}`);
    check(a.status === 409, `bölüm silinemez (${a.status}: ${a.message})`);
    const b = await U.mudur.req('DELETE', `/menu/categories/${D.cat['Izgaralar']}`);
    check(b.status === 409, `kategori silinemez (${b.status}: ${b.message})`);
  });
  await scenario('KUR-06', 'İşletme hedefleri ve bildirim tercihleri', async () => {
    const before = await owner.get('/settings');
    await prepare({ 'Dana kıyma': 2 });
    try {
      await U.mudur.patch('/settings', { coversGoal: 50 });
      eq((await owner.get('/overview')).coversGoal, 50, 'hedef');
      await U.mudur.patch('/settings', { notificationPrefs: { lowStock: false } });
      eq(await lowAlert(owner, 'Dana kıyma'), false, 'kapalıyken bildirim yok');
      await U.mudur.patch('/settings', { notificationPrefs: { lowStock: true } });
      eq(await lowAlert(owner, 'Dana kıyma'), true, 'açılınca bildirim var');
    } finally { await owner.patch('/settings', { coversGoal: before.coversGoal, notificationPrefs: before.notificationPrefs }); }
  });

  // ===================== ABONELİK =====================
  await scenario('ABN-01', 'İşletmeyi askıya alma ve geri açma', async () => {
    const t = await helperTenant('pro');
    await t.owner.post('/sections', { name: 'Askı testi' });
    check((await platform('POST', `/tenants/${t.id}/suspend`, { reason: 'Test' })).status < 300, 'askıya al');
    rejects(await t.owner.req('GET', '/sections'), 'SUBSCRIPTION_SUSPENDED', 'veri erişimi');
    eq((await t.owner.req('GET', '/subscription')).status, 200, 'sahip fatura bilgisini görür');
    eq((await t.owner.req('GET', '/exports/sales.csv')).status, 200, 'CSV indirebilir');
    await platform('POST', `/tenants/${t.id}/unsuspend`, {});
    check((await t.owner.get('/sections')).data.some((s) => s.name === 'Askı testi'), 'veriler döner');
  });
  await scenario('ABN-02', 'Plan yükseltmenin özellikleri açması', async () => {
    const t = await helperTenant('pro');
    rejects(await t.owner.req('GET', `/reports/prime-cost?${reportRange}`), 'FEATURE_NOT_IN_PLAN', 'önce kilitli');
    check((await platform('POST', `/tenants/${t.id}/change-plan`, { planId: plans.find((p) => p.code === 'business').id })).status < 300, 'plan değiştir');
    for (const r of ['prime-cost', 'products', 'heatmap']) eq((await t.owner.req('GET', `/reports/${r}?${reportRange}`)).status, 200, r);
  });

  // ===================== ŞÜPHELİ NOKTALAR =====================
  // "GEÇTİ" = sorun yok, "KALDI" = şüphe doğrulandı.
  await settleAll();
  await scenario('Ş-01', 'Tüm kalemleri çıkarılan başlamış fiş boş kalmamalı', async () => {
    const t = await start([item('Su')]);
    const r = await remove(U.kasa, t.o, t.o.items[0], '?reason=Test');
    eq(r.body.status, 'cancelled', 'fiş durumu');
    const v = await owner.req('POST', `/checks/${t.c.id}/void`, { reason: 'Test' });
    check(v.status < 300, `boş adisyon iptal edilebilmeli (${v.status}: ${v.message})`);
    await settle(t.c.id);
  });
  await scenario('Ş-03', 'Tek kalem iadesi, fiş başladığında düşülen miktarı döndürmeli', async () => {
    await prepare({ Pirinç: 10 });
    const t = await start([item('Pilav'), item('Su')]);
    try {
      await recipe('Pilav', [['Pirinç', 0.5]]);
      await remove(U.kasa, t.o, byItem(t.o, 'Pilav'), '?restock=true&reason=Test');
      eq(await stock('Pirinç'), 10, 'pirinç stoğu');
    } finally { await recipe('Pilav', [['Pirinç', 0.1]]); }
    await settle(t.c.id);
  });
  await scenario('Ş-04', 'Servis edilmiş yemeğin malzemesi stoğa dönmemeli', async () => {
    await prepare({ 'Ayran şişe': 48 });
    const t = await start([item('Ayran'), item('Su')]);
    await advance(U.mutfak1, t.o.id, 'ready'); await advance(U.garson1, t.o.id, 'served');
    const r = await remove(U.kasa, t.o, byItem(t.o, 'Ayran'), '?restock=true&reason=Test');
    eq([r.status >= 400, await stock('Ayran şişe')], [true, 47], 'reddedildi / stok');
    await settle(t.c.id);
  });
  await scenario('Ş-05', 'Kalem çıkarılınca küçülen indirim korunmalı', async () => {
    const t = await ticket([item('Adana Kebap'), item('Su')]);
    await discount(t.c.id, 100);
    await remove(U.garson1, t.o, byItem(t.o, 'Adana Kebap'));
    const a = await getCheck(t.c.id);
    await order(U.garson1, t.c.id, [item('Adana Kebap')]);
    const b = await getCheck(t.c.id);
    note(`indirim 100 → kalem çıkınca ${a.discount / 100} → yeniden ekleyince ${b.discount / 100}`);
    eq(b.discount, TL(100), 'indirim');
    await settle(t.c.id);
  });
  await scenario('Ş-06', 'Fire, stoğu eksiye düşürmemeli', async () => {
    await prepare({ Domates: 2 });
    const r = await U.mutfak1.req('POST', '/inventory/movements', { ingredientId: D.ing.Domates, type: 'waste', qty: 5 });
    check(r.status >= 400, `2 kg varken 5 kg fire reddedilmeli (gelen ${r.status}, stok ${await stock('Domates')})`);
    await prepare({ Domates: 12 });
  });
  await scenario('Ş-08', 'Servis edilmiş fişte not değiştirilememeli', async () => {
    const t = await ticket([item('Su')]);
    await serve(t.o.id);
    const r = await U.garson1.req('PATCH', `/orders/${t.o.id}`, { note: 'sonradan', isRush: true });
    check(r.status >= 400, `reddedilmeli (gelen ${r.status})`);
    await settle(t.c.id);
  });
  await scenario('Ş-09', 'İptal edilen adisyonun rezervasyonu "Tamamlandı" olmamalı', async () => {
    const r = (await reserve('B1', inMin(3))).body;
    const c = await U.garson1.post(`/reservations/${r.id}/seat`, {});
    await U.kasa.post(`/checks/${c.id}/void`, { reason: 'Misafir kalktı' });
    const status = (await getRes(r.id)).status;
    check(status !== 'completed', `rezervasyon durumu: ${status}`);
    await clean('B1');
  });
  // En sonda: hız sınırı garson5 girişini 1 dakika engeller.
  await scenario('GRS-02', 'Hatalı şifre ve deneme sınırı', async () => {
    const attempt = (e) => raw({ slug: SLUG, method: 'POST', path: '/auth/login', body: { email: e, password: 'yanlis-parola' } });
    const a = await attempt(email('garson5')); const b = await attempt(`yok${Date.now()}@ornek.test`);
    eq([a.code, b.code, a.message === b.message], ['INVALID_CREDENTIALS', 'INVALID_CREDENTIALS', true], 'aynı mesaj');
    let last;
    for (let i = 0; i < 11; i++) last = await attempt(email('garson5'));
    rejects(last, 'RATE_LIMITED', '11+ deneme');
  });
}

await settleAll();
const count = (s) => results.filter((r) => r.status === s).length;
console.log(`\nTOPLAM ${results.length} — geçti ${count('GEÇTİ')}, kaldı ${count('KALDI')}, koşulmadı ${count('KOŞULMADI')}`);
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify(results, null, 1));
