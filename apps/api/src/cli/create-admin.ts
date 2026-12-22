/**
 * İlk platform yöneticisi:
 *   npm run create-admin -w apps/api -- --email siz@alanadiniz.com --name "Ad Soyad"
 * Şifre ADMIN_PASSWORD ortam değişkeninden okunur; yoksa üretilip bir kez yazdırılır.
 * Aynı e-posta varsa şifre ve ad güncellenir, açık oturumlar kapatılır.
 */
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { zEmail, zName, zPassword } from '@sofra/shared';
import { loadConfig, loadEnvFile } from '../config';
import { platformAdmins, platformSessions } from '../db/schema';
import { closePools, initPools } from '../db/pools';
import { withPlatform } from '../db/withPlatform';
import { hashPassword } from '../lib/password';

loadEnvFile();
const { values } = parseArgs({ options: { email: { type: 'string' }, name: { type: 'string' } } });
const email = zEmail.safeParse(values.email ?? '');
const name = zName.safeParse(values.name ?? 'Yönetici');
const generated = process.env.ADMIN_PASSWORD ? null : randomBytes(12).toString('base64url');
const password = zPassword.safeParse(process.env.ADMIN_PASSWORD ?? generated);
if (!email.success || !name.success || !password.success) {
  console.error('Kullanım: create-admin --email <e-posta> [--name <ad>]  (ADMIN_PASSWORD en az 10 karakter)');
  process.exit(1);
}

const config = loadConfig();
initPools({ appUrl: config.DATABASE_URL_APP, platformUrl: config.DATABASE_URL_PLATFORM, max: 2 });
const passwordHash = await hashPassword(password.data);
await withPlatform(async (tx) => {
  const [existing] = await tx.select().from(platformAdmins).where(sql`lower(${platformAdmins.email}) = ${email.data}`);
  if (existing) {
    await tx.update(platformAdmins).set({ passwordHash, name: name.data, isActive: true }).where(eq(platformAdmins.id, existing.id));
    await tx.delete(platformSessions).where(eq(platformSessions.adminId, existing.id));
  } else await tx.insert(platformAdmins).values({ email: email.data, name: name.data, passwordHash });
});
await closePools();
console.log(`Platform yöneticisi hazır: ${email.data}`);
if (generated) console.log(`Geçici şifre (bir kez gösterilir): ${generated}`);
