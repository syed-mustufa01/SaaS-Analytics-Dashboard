import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/globalSetup.ts',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    maxWorkers: 4,
    env: {
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'only-used-by-the-automated-tests-0123456789',
      APP_URL: 'http://localhost:5173',
      CORS_ORIGINS: '',
      SHOW_EMAIL_LINKS: 'true',
      BILLING_DRIVER: 'sandbox',
      DISABLE_RATE_LIMITS: 'true',
      SMTP_HOST: '',
      SERVE_FRONTEND_DIR: '',
    },
  },
});
