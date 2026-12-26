import 'dotenv/config';
import { z } from 'zod';

const flag = z.enum(['true', 'false']).default('false').transform((v) => v === 'true');
const optional = z.string().trim().default('');

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(4000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  /** Where the web app is served. Used for links in emails, Stripe redirects and CORS. */
  APP_URL: z.url().default('http://localhost:5173'),
  CORS_ORIGINS: optional,
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET needs at least 32 characters'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  SMTP_HOST: optional,
  SMTP_PORT: z.coerce.number().int().default(587),
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  MAIL_FROM: z.string().default('Tessaly <no-reply@example.com>'),
  /** Local development only: returns verification, reset and invitation links in API answers. */
  SHOW_EMAIL_LINKS: flag,
  /** "stripe" talks to Stripe test mode. "sandbox" simulates Stripe locally and is refused in production. */
  BILLING_DRIVER: z.enum(['stripe', 'sandbox']).default('stripe'),
  STRIPE_SECRET_KEY: optional,
  STRIPE_WEBHOOK_SECRET: optional,
  /** Lets the tests point the Stripe client at a mock server. */
  STRIPE_API_BASE: optional,
  SEED_DEMO_PASSWORD: optional,
  SERVE_FRONTEND_DIR: optional,
  DISABLE_RATE_LIMITS: flag,
});

export type Env = z.output<typeof schema>;

/** Settings that are convenient locally and dangerous in production are refused at start-up. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`The configuration is not valid:\n${parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')}`);
  }
  const env = parsed.data;
  if (env.STRIPE_SECRET_KEY && !/^(sk|rk)_test_/.test(env.STRIPE_SECRET_KEY)) {
    throw new Error('STRIPE_SECRET_KEY is not a test-mode key. Tessaly only runs with Stripe test mode; see docs/STRIPE.md.');
  }
  if (env.NODE_ENV === 'production') {
    if (env.BILLING_DRIVER === 'sandbox') throw new Error('BILLING_DRIVER=sandbox is for local development and cannot run in production.');
    if (env.SHOW_EMAIL_LINKS) throw new Error('SHOW_EMAIL_LINKS=true would leak account links and cannot run in production.');
    if (env.DISABLE_RATE_LIMITS) throw new Error('DISABLE_RATE_LIMITS=true cannot run in production.');
  }
  return env;
}

export const env = parseEnv(process.env);

export const appUrl = env.APP_URL.replace(/\/$/, '');
export const isHttps = appUrl.startsWith('https://');
export const allowedOrigins = [new URL(appUrl).origin, ...env.CORS_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean)];
export const stripeReady = env.BILLING_DRIVER === 'stripe' && Boolean(env.STRIPE_SECRET_KEY);
