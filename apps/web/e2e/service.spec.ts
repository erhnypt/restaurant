/**
 * P5: servis ekranları. Kendi boş işletmesini kurar; seed gerekmez.
 */
import { expect, test, type Browser, type Page } from '@playwright/test';

const PORT = process.env.WEB_PORT ?? '5173';
const run = Math.random().toString(36).slice(2, 8);
const slug = `e2e-s-${run}`;
const at = (path = '/', sub: string | null = slug) => `http://${sub ? `${sub}.` : ''}localhost:${PORT}${path}`;
const password = 'e2e-servis-parola-1';
const emails = { owner: `sahip-${run}@ornek.test`, waiter: `garson-${run}@ornek.test`, kitchen: `mutfak-${run}@ornek.test` };

/** 4xx kaynak hataları (beklenen 401/409) dışındaki konsol hataları testi düşürür. */
const consoleErrors: string[] = [];
function watch(page: Page) {
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) consoleErrors.push(m.text());
  });
}
async function newPage(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul' });
  const page = await context.newPage();
  watch(page);
  return page;
}
async function login(page: Page, email: string, pass = password) {
  await page.goto(at('/giris'));
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(pass);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page).not.toHaveURL(/\/giris/);
}
/** Aynı kökenden API çağrısı (çerez + Origin tarayıcıdan). */
async function call<T = unknown>(page: Page, method: string, path: string, body?: unknown): Promise<T> {
  return page.evaluate(async ([m, p, b]) => {
    const res = await fetch(`/api/v1${p as string}`, {
      method: m as string,
      headers: { 'x-client': 'web', ...(b ? { 'content-type': 'application/json' } : {}), 'idempotency-key': crypto.randomUUID?.() ?? '' },
      body: b ? JSON.stringify(b) : undefined,
    });
    if (!res.ok) throw new Error(`${m as string} ${p as string}: ${res.status} ${await res.text()}`);
    return res.status === 204 ? null : res.json();
  }, [method, path, body] as const) as Promise<T>;
}

test.describe.configure({ mode: 'serial' });
test.afterEach(() => {
  expect(consoleErrors.splice(0), 'konsol hataları').toEqual([]);
});

let owner: Page;

test.beforeAll(async ({ browser }) => {
  const page = await newPage(browser);
  await page.goto(at('/kayit', null));
  await call(page, 'POST', '/public/signup', {
    businessName: 'Servis Deneme', slug, name: 'Deneme Sahibi', email: emails.owner, phone: '05321234567', password, acceptTerms: true,
  });
  await page.context().close();
  owner = await newPage(browser);
  await login(owner, emails.owner);
});
test.afterAll(async () => {
  await owner.context().close();
});

test('boş işletmede her ekran yönlendirici boş durum gösterir', async () => {
  await expect(owner.getByText('İşletmenizi birkaç adımda hazırlayın')).toBeVisible();
  for (const [path, text] of [
    ['/mutfak', 'Mutfakta bekleyen fiş yok'],
    ['/salon', 'Salonunuzu kurun'],
    ['/rezervasyonlar', 'Bu gün için rezervasyon yok'],
    ['/misafirler', 'Misafir defteri boş'],
  ] as const) {
    await owner.goto(at(path));
    await expect(owner.getByRole('heading', { name: text })).toBeVisible();
  }
});

test('salon düzenleme modunda bölüm ve masa kurulur', async () => {
  await owner.goto(at('/salon'));
  await owner.getByRole('button', { name: 'Bölüm ekle' }).click();
  await owner.getByLabel('Bölüm adı').fill('Salon');
  await owner.getByRole('button', { name: 'Kaydet' }).click();
  for (const label of ['M1', 'M2', 'M3']) {
    await owner.getByRole('button', { name: 'Masa ekle' }).first().click();
    await expect(owner.getByLabel('Masa adı')).toHaveValue(label);
    await owner.getByRole('button', { name: 'Kaydet' }).click();
    await expect(owner.getByTestId(`table-${label}`).first()).toBeVisible();
  }
  const category = await call<{ id: string }>(owner, 'POST', '/menu/categories', { name: 'Yemekler' });
  for (const [name, price, station] of [['Mercimek çorbası', 9000, 'hot'], ['Izgara köfte', 24000, 'grill']] as const) {
    await call(owner, 'POST', '/menu/products', { categoryId: category.id, name, price, station });
  }
});

test('masaya oturt → sipariş → mutfakta ilerlet → ödeme → masa temizlik', async () => {
  await owner.goto(at('/salon'));
  await owner.getByTestId('table-M1').first().click();
  const drawer = owner.getByRole('dialog', { name: 'Masa M1' });
  await drawer.getByRole('button', { name: 'Masaya oturt' }).click();
  await drawer.getByRole('button', { name: 'Sipariş ekle' }).click();
  await drawer.getByRole('button', { name: /Izgara köfte/ }).click();
  await drawer.getByRole('button', { name: 'Izgara köfte adedi artır' }).click();
  await drawer.getByRole('button', { name: 'Mutfağa gönder' }).click();
  await expect(drawer.getByRole('region', { name: /Fiş/ })).toContainText('Yeni');

  await owner.goto(at('/mutfak'));
  const ticket = owner.getByTestId('ticket').filter({ hasText: 'Masa M1' });
  await ticket.getByRole('button', { name: 'Başla' }).click();
  await expect(ticket).toHaveAttribute('data-status', 'preparing');
  await ticket.getByRole('button', { name: 'Hazır', exact: true }).click();
  await ticket.getByRole('button', { name: 'Servis et' }).click();
  await expect(ticket).toHaveAttribute('data-status', 'served');

  await owner.goto(at('/salon'));
  await owner.getByTestId('table-M1').first().click();
  await drawer.getByRole('button', { name: 'Hesap iste' }).click();
  await expect(owner.getByTestId('table-M1').first()).toHaveAttribute('data-status', 'bill');
  await drawer.getByRole('radio', { name: 'Kart', exact: true }).click();
  await drawer.getByRole('button', { name: 'Ödeme al' }).click();
  await expect(drawer.getByText('Kapandı')).toBeVisible();
  await drawer.getByRole('button', { name: 'Temizlendi' }).click();
  await expect(owner.getByTestId('table-M1').first()).toHaveAttribute('data-status', 'free');
});

test('rezervasyon oluştur, çakışmayı gör, oturt', async () => {
  await owner.goto(at('/rezervasyonlar?yeni=1'));
  const form = owner.getByRole('dialog', { name: 'Yeni rezervasyon' });
  // Yarın: "bugün 23:30" gece yarısından sonra geçmiş saat sayılır.
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Europe/Istanbul' });
  const fill = async (name: string) => {
    await form.getByLabel('Misafir adı').fill(name);
    await form.getByLabel('Tarih').fill(tomorrow);
    await form.getByLabel('Saat').fill('23:30');
    await form.getByLabel('Masa').selectOption({ label: 'M2 · 4 kişilik' });
    await form.getByRole('button', { name: 'Kaydet' }).click();
  };
  await fill('Ayla Deneme');
  // Geniş ekranda varsayılan görünüm çizelgedir.
  await owner.getByRole('radio', { name: 'Liste' }).click();
  await expect(owner.getByRole('article', { name: 'Ayla Deneme rezervasyonu' })).toBeVisible();
  await owner.getByRole('button', { name: 'Rezervasyon ekle' }).click();
  await fill('Burak Deneme');
  await expect(form.getByRole('alert')).toContainText('aynı saatte başka rezervasyon');
  await form.getByRole('button', { name: 'Vazgeç' }).click();

  await owner.getByRole('article', { name: 'Ayla Deneme rezervasyonu' }).getByRole('button', { name: 'Oturt' }).click();
  await expect(owner).toHaveURL(/\/salon\?masa=/);
  await expect(owner.getByRole('dialog', { name: 'Masa M2' })).toContainText('Adisyon #');
});

test('iki tarayıcı: garsonun siparişi mutfakta 2 sn içinde görünür; mutfak rolü kısıtlı', async ({ browser }) => {
  // Şifre verildiğinde zorunlu değişiklik istenmez.
  for (const [email, name, role] of [[emails.waiter, 'Deneme Garson', 'waiter'], [emails.kitchen, 'Deneme Mutfak', 'kitchen']] as const) {
    await call(owner, 'POST', '/users', { email, name, role, password });
  }
  const cook = await newPage(browser);
  await login(cook, emails.kitchen);
  await expect(cook).toHaveURL(at('/mutfak'));
  const nav = cook.getByRole('navigation', { name: 'Ana menü' });
  for (const hidden of ['Genel Bakış', 'Salon', 'Rezervasyon', 'Misafirler']) {
    await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
  }
  await cook.goto(at('/salon'));
  await expect(cook.getByText('Bu sayfa için yetkiniz yok')).toBeVisible();
  const events = cook.waitForResponse((r) => r.url().endsWith('/api/v1/events'));
  await cook.goto(at('/mutfak'));
  await events;
  await expect(cook.getByTestId('ticket').first()).toBeVisible();

  const waiter = await newPage(browser);
  await login(waiter, emails.waiter);
  await waiter.goto(at('/salon'));
  await waiter.getByTestId('table-M3').first().click();
  const drawer = waiter.getByRole('dialog', { name: 'Masa M3' });
  await drawer.getByRole('button', { name: 'Masaya oturt' }).click();
  await drawer.getByRole('button', { name: 'Sipariş ekle' }).click();
  await drawer.getByRole('button', { name: /Mercimek/ }).click();
  await drawer.getByRole('button', { name: 'Mutfağa gönder' }).click();
  await expect(cook.getByTestId('ticket').filter({ hasText: 'Masa M3' })).toBeVisible({ timeout: 2000 });
  await expect(drawer.getByRole('radio', { name: 'Nakit' })).toHaveCount(0);
  await waiter.context().close();
  await cook.context().close();
});

test('sürükleme iyimser; sunucu reddederse fiş geri döner', async () => {
  await owner.goto(at('/mutfak'));
  const ticket = owner.getByTestId('ticket').filter({ hasText: 'Masa M3' });
  await expect(ticket).toHaveAttribute('data-status', 'new');
  const drag = async (column: string) => {
    const handle = (await ticket.getByRole('button', { name: /sürükle/ }).boundingBox())!;
    const target = (await owner.getByRole('region', { name: column, exact: true }).boundingBox())!;
    await owner.mouse.move(handle.x + 5, handle.y + 5);
    await owner.mouse.down();
    await owner.mouse.move(target.x + target.width / 2, target.y + 40, { steps: 12 });
    await owner.mouse.up();
  };
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await owner.route('**/api/v1/orders/*/status', async (route) => {
    await held;
    await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: { code: 'INVALID_TRANSITION', message: 'Bu durum geçişi yapılamaz.', requestId: 'e2e' } }) });
  });
  await drag('Hazırlanıyor');
  await expect(ticket).toHaveAttribute('data-status', 'preparing');
  release();
  await expect(ticket).toHaveAttribute('data-status', 'new');
  await expect(owner.getByText('Bu durum geçişi yapılamaz.')).toBeVisible();
  await owner.unroute('**/api/v1/orders/*/status');
  await drag('Hazırlanıyor');
  await expect(ticket).toHaveAttribute('data-status', 'preparing');
});
