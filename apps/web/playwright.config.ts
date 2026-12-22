import { existsSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

/**
 * Paket başına port: P4 API_PORT=3004 WEB_PORT=5174, P5 3005/5175, P6 3006/5176.
 * DB hazır olmalı (`npm run db:setup && npm run db:migrate`, P3 sonrası `db:seed`).
 * `playwright install` ÇALIŞTIRMAYIN; kurulu Chromium kullanılır (gerekirse PW_CHROMIUM=<yol>).
 */
const webPort = Number(process.env.WEB_PORT ?? 5173);
const apiPort = Number(process.env.API_PORT ?? 3000);
const executablePath = process.env.PW_CHROMIUM && existsSync(process.env.PW_CHROMIUM) ? process.env.PW_CHROMIUM : undefined;
const env = { API_PORT: String(apiPort), WEB_PORT: String(webPort), PUBLIC_PORT: String(webPort) };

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
    { command: 'npm run dev -w @sofra/api', url: `http://127.0.0.1:${apiPort}/api/v1/health`, env, reuseExistingServer: true },
    { command: 'npm run dev -w @sofra/web', url: `http://localhost:${webPort}`, env, reuseExistingServer: true },
  ],
});
