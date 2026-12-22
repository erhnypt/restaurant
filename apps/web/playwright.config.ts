import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Kendi API ve web sunucusunu açar (varsayılan 3100/5273), çalışan `npm run dev` ile çakışmaz.
 * Aynı anda ikinci koşu için: API_PORT=3101 WEB_PORT=5274 npm run test:e2e
 * DB hazır olmalı (`npm run db:setup && npm run db:migrate`, P3 sonrası `db:seed`).
 * `playwright install` ÇALIŞTIRMAYIN; kurulu Chromium kullanılır (gerekirse PW_CHROMIUM=<yol>).
 */
process.env.WEB_PORT ??= '5273'; // spec dosyaları da okur
process.env.API_PORT ??= '3100';
const webPort = Number(process.env.WEB_PORT);
const apiPort = Number(process.env.API_PORT);
const executablePath = process.env.PW_CHROMIUM && existsSync(process.env.PW_CHROMIUM) ? process.env.PW_CHROMIUM : undefined;
const env = { API_PORT: String(apiPort), WEB_PORT: String(webPort), PUBLIC_PORT: String(webPort), SIGNUP_LIMIT_PER_HOUR: '1000', PUBLIC_SIGNUP: 'true', LOG_LEVEL: 'warn' };

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${webPort}`,
    trace: 'retain-on-failure',
    locale: 'tr-TR',
    timezoneId: 'Europe/Istanbul',
    launchOptions: { executablePath },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    { command: 'npm run dev -w @sofra/api', url: `http://127.0.0.1:${apiPort}/api/v1/health`, env, reuseExistingServer: false },
    { command: 'npm run dev -w @sofra/web', url: `http://localhost:${webPort}`, env, reuseExistingServer: false },
  ],
});
