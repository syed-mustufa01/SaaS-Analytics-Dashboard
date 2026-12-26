import { existsSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** Runs the production build of the web app on the real API, with its own database that is filled afresh. */
const backend = path.resolve(import.meta.dirname, '../backend');
if (existsSync(`${backend}/.env`)) process.loadEnvFile(`${backend}/.env`);
const port = 4100;
const baseURL = `http://localhost:${port}`;
const database = new URL(process.env.TEST_MONGODB_URI ?? 'mongodb://127.0.0.1:27017/?replicaSet=rs0');
database.pathname = '/tessaly_test_e2e';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL, locale: 'en-US', timezoneId: 'America/New_York', trace: 'retain-on-failure', contextOptions: { reducedMotion: 'reduce' }, launchOptions: { executablePath: process.env.CHROMIUM_PATH || undefined } },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1360, height: 850 } } }],
  webServer: {
    command: 'npx tsx src/seed/run.ts --reset && npx tsx src/server.ts',
    cwd: backend,
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    env: {
      NODE_ENV: 'development',
      PORT: String(port),
      MONGODB_URI: database.href,
      APP_URL: baseURL,
      JWT_ACCESS_SECRET: 'only-used-by-the-automated-tests-0123456789',
      SEED_DEMO_PASSWORD: 'demo-tessaly-1',
      BILLING_DRIVER: 'sandbox',
      SHOW_EMAIL_LINKS: 'true',
      DISABLE_RATE_LIMITS: 'true',
      SMTP_HOST: '',
      SERVE_FRONTEND_DIR: path.resolve(import.meta.dirname, 'dist'),
    },
  },
});
