/**
 * P4: kayıt → giriş → çıkış, rol gezinmesi, abonelik bandı/askı, admin ödeme işaretleme.
 * Kendi işletmesini ve platform yöneticisini kurar; seed gerekmez. `psql` gerekir (zamanı ileri almak için).
 */
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test, type Browser, type Page } from '@playwright/test';

const PORT = process.env.WEB_PORT ?? '5173';
const at = (sub: string | null, path = '/') => `http://${sub ? `${sub}.` : ''}localhost:${PORT}${path}`;
const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const OWNER_DB = process.env.DATABASE_URL_OWNER ?? 'postgres://sofra_owner:sofra_owner@127.0.0.1:5432/sofra';

const run = Math.random().toString(36).slice(2, 8);
const slug = `e2e-${run}`;
const owner = { email: `sahip-${run}@ornek.test`, password: 'e2e-sahip-parola-1' };
const admin = { email: `yonetici-${run}@ornek.test`, password: 'e2e-admin-parola-1' };

const sql = (query: string) => execFileSync('psql', [OWNER_DB, '-v', 'ON_ERROR_STOP=1', '-qtAc', query], { encoding: 'utf8' }).trim();

/** 4xx kaynak hataları (beklenen 401/402) dışındaki konsol hataları testi düşürür. */
const consoleErrors: string[] = [];
function watch(page: Page) {
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/status of 40[123]/.test(m.text())) consoleErrors.push(m.text());
  });
}

async function newPage(browser: Browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'tr-TR' });
  const page = await context.newPage();
  watch(page);
  return page;
}

async function login(page: Page, sub: string, email: string, password: string) {
  await page.goto(at(sub, '/giris'));
  await page.getByLabel('E-posta').fill(email);
  await page.getByLabel('Şifre').fill(password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  execFileSync('npm', ['run', 'create-admin', '-w', 'apps/api', '--', '--email', admin.email, '--name', 'E2E Yönetici'], {
    cwd: ROOT,
    env: { ...process.env, ADMIN_PASSWORD: admin.password },
    stdio: 'pipe',
  });
});
test.afterEach(() => {
  expect(consoleErrors.splice(0), 'konsol hataları').toEqual([]);
});

test('kayıt → giriş → çıkış', async ({ page }) => {
  watch(page);
  await page.goto(at(null, '/kayit'));
  await page.getByLabel('İşletme adı').fill('E2E Lokantası');
  await expect(page.getByLabel('İşletme adresi')).toHaveValue('e2e-lokantasi');
  await page.getByLabel('İşletme adresi').fill(slug);
  await expect(page.getByTestId('slug-status')).toContainText('kullanılabilir');
  await page.getByLabel('Adınız soyadınız').fill('Deneme Sahibi');
  await page.getByLabel('E-posta').fill(owner.email);
  await page.getByLabel('Telefon').fill('05321234567');
  await page.getByLabel('Şifre').fill(owner.password);
  await page.getByRole('checkbox').click();
  await page.getByRole('button', { name: 'Hesabı oluştur' }).click();

  await page.getByRole('link', { name: 'Giriş sayfasına git' }).click();
  await expect(page).toHaveURL(new RegExp(`^http://${slug}\\.localhost:${PORT}/giris`));
  await expect(page.getByLabel('E-posta')).toHaveValue(owner.email);

  await page.getByLabel('Şifre').fill('yanlis-parola-123');
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('alert')).toContainText('E-posta veya şifre hatalı');

  await page.getByLabel('Şifre').fill(owner.password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Genel Bakış' })).toBeVisible();

  await page.getByRole('button', { name: 'Hesap', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Çıkış yap' }).click();
  await expect(page).toHaveURL(at(slug, '/giris'));
  await page.goto(at(slug, '/ayarlar'));
  await expect(page).toHaveURL(new RegExp('/giris\\?next=%2Fayarlar'));
});

test('klavye: içeriğe atla ve komut paleti', async ({ page }) => {
  watch(page);
  await login(page, slug, owner.email, owner.password);
  await expect(page.getByRole('heading', { level: 1, name: 'Genel Bakış' })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'İçeriğe geç' })).toBeFocused();
  await page.keyboard.press('Control+k');
  await expect(page.getByRole('dialog', { name: 'Arama ve komutlar' })).toBeVisible();
  await page.getByRole('combobox').fill('mutfak');
  await page.getByRole('option', { name: 'Mutfak' }).waitFor();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(at(slug, '/mutfak'));
});

test('yeni mutfak kullanıcısı: geçici şifre, zorunlu değişiklik, izinli menü', async ({ page, browser }) => {
  watch(page);
  await login(page, slug, owner.email, owner.password);
  await expect(page.getByRole('heading', { level: 1, name: 'Genel Bakış' })).toBeVisible();
  await page.goto(at(slug, '/ayarlar/kullanicilar'));
  await page.getByRole('button', { name: 'Kullanıcı ekle' }).click();
  await page.getByLabel('Ad soyad').fill('Mutfak Deneme');
  await page.getByLabel('E-posta').fill(`mutfak-${run}@ornek.test`);
  await page.getByLabel('Rol').selectOption('kitchen');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  const temporary = await page.getByRole('textbox', { name: 'Geçici şifre' }).inputValue();

  const cook = await newPage(browser);
  await login(cook, slug, `mutfak-${run}@ornek.test`, temporary);
  await expect(cook).toHaveURL(at(slug, '/sifre-degistir'));
  await cook.getByLabel('Geçici şifre').fill(temporary);
  await cook.getByLabel('Yeni şifre', { exact: true }).fill('e2e-mutfak-parola-1');
  await cook.getByLabel('Yeni şifre (tekrar)').fill('e2e-mutfak-parola-1');
  await cook.getByRole('button', { name: 'Şifreyi değiştir' }).click();
  await expect(cook).toHaveURL(at(slug, '/mutfak'));
  const nav = cook.getByRole('navigation', { name: 'Ana menü' });
  await expect(nav.getByRole('link', { name: 'Mutfak' })).toBeVisible();
  for (const hidden of ['Genel Bakış', 'Salon', 'Raporlar']) await expect(nav.getByRole('link', { name: hidden })).toHaveCount(0);
  // Dock da role göre süzülür.
  const dock = cook.getByRole('toolbar', { name: 'Hızlı eylemler' });
  await expect(dock.getByRole('button', { name: 'Ara' })).toBeVisible();
  for (const hidden of ['Yeni sipariş', 'Yeni rezervasyon', 'Bekleme listesi', 'Misafirler', 'Dışa aktar']) {
    await expect(dock.getByLabel(hidden)).toHaveCount(0);
  }
  await cook.goto(at(slug, '/raporlar'));
  await expect(cook.getByText('Bu sayfa için yetkiniz yok')).toBeVisible();
  await cook.context().close();
});

test('admin ödeme işaretler → kiracı bandı kalkar; askı ekranı', async ({ page, browser }) => {
  watch(page);
  await login(page, slug, owner.email, owner.password);
  const banner = page.getByTestId('subscription-banner');
  await expect(banner).toHaveAttribute('data-status', 'trialing');

  // Zamanı ileri al: deneme dün bitmiş. NOTIFY önbelleği temizler ve açık sekmeyi tazeler.
  const tenantId = sql(`select id from tenants where slug = '${slug}'`);
  sql(`update subscriptions set paid_through = now() - interval '1 day' where tenant_id = '${tenantId}';
       select pg_notify('sofra_events', json_build_object('tenantId', '${tenantId}', 'topic', 'subscription')::text)`);
  await expect(banner).toHaveAttribute('data-status', 'read_only');

  const staff = await newPage(browser);
  await staff.goto(at('admin', '/giris'));
  await staff.getByLabel('E-posta').fill(admin.email);
  await staff.getByLabel('Şifre').fill(admin.password);
  await staff.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(staff.getByRole('heading', { level: 1, name: 'Özet' })).toBeVisible();
  await staff.goto(at('admin', `/isletmeler/${tenantId}`));

  // Deneme 1 gün uzatılınca dönem sonu 7 günün içine girer ve fatura açılır.
  await staff.getByRole('button', { name: 'Denemeyi uzat' }).click();
  await staff.getByLabel('Gün').fill('1');
  await staff.getByRole('button', { name: 'Uzat', exact: true }).click();
  await expect(banner).toHaveAttribute('data-status', 'trialing');

  await page.goto(at(slug, '/ayarlar/abonelik'));
  await expect(page.getByText('Açık fatura', { exact: true })).toBeVisible();

  await staff.getByRole('button', { name: 'Ödendi işaretle' }).click();
  await staff.getByRole('button', { name: 'Ödemeyi kaydet' }).click();
  await expect(staff.getByText('Ödeme işlendi.')).toBeVisible();
  await expect(banner).toHaveCount(0);

  await staff.getByRole('button', { name: 'Askıya al' }).click();
  await staff.getByLabel('Gerekçe').fill('e2e denemesi');
  await staff.getByRole('dialog').getByRole('button', { name: 'Askıya al' }).click();
  await expect(page.getByRole('heading', { name: 'Abonelik askıda' })).toBeVisible();
  await staff.getByRole('button', { name: 'Askıyı kaldır' }).click();
  await staff.getByRole('dialog').getByRole('button', { name: 'Askıyı kaldır' }).click();
  // Askıda SSE kapalı: /me yoklaması ekranı geri getirir.
  await expect(page.getByRole('heading', { level: 1, name: 'Ayarlar' })).toBeVisible({ timeout: 25_000 });
  await staff.context().close();
});

test('panelden işletme açma → sahip geçici şifreyle girer → şifre değiştirir', async ({ page, browser }) => {
  watch(page);
  const newSlug = `panel-${run}`;
  const email = `panel-${run}@ornek.test`;
  await page.goto(at('admin', '/giris'));
  await page.getByLabel('E-posta').fill(admin.email);
  await page.getByLabel('Şifre').fill(admin.password);
  await page.getByRole('button', { name: 'Giriş yap' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Özet' })).toBeVisible();
  await page.goto(at('admin', '/isletmeler'));

  await page.getByRole('button', { name: 'Yeni işletme' }).click();
  const form = page.getByRole('dialog', { name: 'Yeni işletme' });
  await form.getByLabel('İşletme adı').fill('Panel Şubesi');
  await expect(form.getByLabel('İşletme adresi')).toHaveValue('panel-subesi');
  await form.getByLabel('İşletme adresi').fill(slug);
  await expect(form.getByText('Bu adres kullanımda.')).toBeVisible();
  await expect(form.getByRole('button', { name: 'İşletmeyi aç' })).toBeDisabled();
  await form.getByLabel('İşletme adresi').fill(newSlug);
  await expect(form.getByTestId('slug-status')).toContainText('kullanılabilir');
  await form.getByLabel('Sahip adı soyadı').fill('Panel Sahibi');
  await form.getByLabel('Sahip e-postası').fill(email);
  await form.getByLabel('Telefon').fill('05321234567');
  await expect(form.getByLabel('Plan')).not.toHaveValue('');
  await form.getByRole('button', { name: 'İşletmeyi aç' }).click();

  await expect(form.getByRole('alert')).toContainText('yalnızca şimdi gösteriliyor');
  await expect(form.getByRole('textbox', { name: 'İşletme adresi' })).toHaveValue(at(newSlug));
  await expect(form.getByRole('textbox', { name: 'Sahip e-postası' })).toHaveValue(email);
  const temporary = await form.getByRole('textbox', { name: 'Geçici şifre' }).inputValue();
  await form.getByRole('button', { name: 'Kapat' }).click();
  await expect(page.getByRole('row').filter({ hasText: newSlug }).getByRole('cell', { name: 'Panel Şubesi' })).toBeVisible();
  // Yeniden açınca şifre görünmez, boş form gelir.
  await page.getByRole('button', { name: 'Yeni işletme' }).click();
  await expect(form.getByLabel('İşletme adı')).toHaveValue('');

  const boss = await newPage(browser);
  await login(boss, newSlug, email, temporary);
  await expect(boss).toHaveURL(at(newSlug, '/sifre-degistir'));
  await boss.getByLabel('Geçici şifre').fill(temporary);
  await boss.getByLabel('Yeni şifre', { exact: true }).fill('e2e-panel-parola-1');
  await boss.getByLabel('Yeni şifre (tekrar)').fill('e2e-panel-parola-1');
  await boss.getByRole('button', { name: 'Şifreyi değiştir' }).click();
  await expect(boss.getByRole('heading', { level: 1, name: 'Genel Bakış' })).toBeVisible();
  await boss.context().close();
});

test('kayıt kapalıyken tanıtım sitesinde kayıt bağlantısı ve formu yok', async ({ page }) => {
  watch(page);
  // Sunucu tarafı (403) API testinde; burada yalnızca /meta yanıtı kapalıya çevrilir.
  await page.route('**/api/v1/meta', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), publicSignup: false } });
  });
  for (const path of ['/', '/fiyatlar']) {
    await page.goto(at(null, path));
    await expect(page.getByText('Hesap için bizimle iletişime geçin.').first()).toBeVisible();
    await expect(page.locator('a[href="/kayit"]')).toHaveCount(0);
  }
  await page.goto(at(null, '/kayit'));
  await expect(page.getByRole('heading', { name: 'Kayıt kapalı' })).toBeVisible();
  await expect(page.locator('form')).toHaveCount(0);
});
