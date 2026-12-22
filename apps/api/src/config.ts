import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const DEV = {
  DATABASE_URL_OWNER: 'postgres://sofra_owner:sofra_owner@127.0.0.1:5432/sofra',
  DATABASE_URL_APP: 'postgres://sofra_app:sofra_app@127.0.0.1:5432/sofra',
  DATABASE_URL_PLATFORM: 'postgres://sofra_platform:sofra_platform@127.0.0.1:5432/sofra',
  JWT_SECRET: 'sofra-development-only-secret-not-for-production',
};

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  BASE_DOMAIN: z.string().min(1).toLowerCase(),
  PUBLIC_SCHEME: z.enum(['http', 'https']),
  PUBLIC_PORT: z.string().regex(/^\d*$/).default(''),
  API_PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL_APP: z.string().min(1),
  DATABASE_URL_PLATFORM: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  TRIAL_DAYS: z.coerce.number().int().min(0).max(90).default(14),
  SAAS_VAT_BP: z.coerce.number().int().min(0).max(10000).default(2000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MIN_ANDROID_VERSION: z.coerce.number().int().min(1).default(1),
  // Kiracıya gösterilen havale/EFT hesabı; üçü birlikte verilir.
  BILLING_ACCOUNT_NAME: z.string().trim().default(''),
  BILLING_BANK_NAME: z.string().trim().default(''),
  BILLING_IBAN: z.string().trim().default(''),
  /** Herkese açık kayıt (POST /public/signup). Kapalıyken işletmeleri yalnızca platform yöneticisi açar. */
  PUBLIC_SIGNUP: z.preprocess((v) => (v === '' ? undefined : v), z.stringbool().default(false)),
  /** IP başına saatlik kayıt. Üretimde her zaman 5'tir (aşağıda); yalnızca e2e koşusu yükseltir. */
  SIGNUP_LIMIT_PER_HOUR: z.coerce.number().int().min(1).default(5),
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
});

export type Config = z.infer<typeof schema>;

export function loadEnvFile(): void {
  if (process.env.NODE_ENV === 'production') return;
  for (const rel of ['../../../.env', '../.env']) {
    const file = fileURLToPath(new URL(rel, import.meta.url));
    if (existsSync(file)) process.loadEnvFile(file);
  }
}

/** Üretimde sır ve bağlantı varsayılanı yoktur. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const prod = env.NODE_ENV === 'production';
  const defaults = prod
    ? { PUBLIC_SCHEME: 'https' }
    : { ...DEV, BASE_DOMAIN: 'localhost', PUBLIC_SCHEME: 'http', PUBLIC_PORT: '5173' };
  const parsed = schema.safeParse({ ...defaults, ...env });
  if (!parsed.success) {
    throw new Error(`Geçersiz ortam değişkenleri:\n${z.prettifyError(parsed.error)}`);
  }
  if (prod && parsed.data.JWT_SECRET === DEV.JWT_SECRET) throw new Error('JWT_SECRET üretim için değiştirilmeli.');
  return prod ? { ...parsed.data, SIGNUP_LIMIT_PER_HOUR: 5 } : parsed.data;
}

export function ownerDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const url = env.DATABASE_URL_OWNER ?? (env.NODE_ENV === 'production' ? undefined : DEV.DATABASE_URL_OWNER);
  if (!url) throw new Error('DATABASE_URL_OWNER gerekli.');
  return url;
}

/** GET /subscription → paymentInfo */
export function paymentInfo(config: Config): { accountName: string; bankName: string; iban: string } | null {
  const { BILLING_ACCOUNT_NAME: accountName, BILLING_BANK_NAME: bankName, BILLING_IBAN: iban } = config;
  return accountName && bankName && iban ? { accountName, bankName, iban } : null;
}

/** Kiracı/yüzey bağlantısı üretir, ör. https://lokanta.sofra.example/giris */
export function publicUrl(config: Config, subdomain: string | null, path = '/'): string {
  const host = subdomain ? `${subdomain}.${config.BASE_DOMAIN}` : config.BASE_DOMAIN;
  const port = config.PUBLIC_PORT ? `:${config.PUBLIC_PORT}` : '';
  return `${config.PUBLIC_SCHEME}://${host}${port}${path}`;
}
